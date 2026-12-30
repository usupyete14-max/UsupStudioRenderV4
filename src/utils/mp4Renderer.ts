import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  canEncodeVideo,
} from 'mediabunny';
import { computeStoryTimeline } from './engineHelpers';
import {
  buildOutputFileName,
  computeRenderProgress,
  computeVideoBitrate,
  type RenderProgress,
} from './renderMath';
import {
  DEFAULT_AAC_BITRATE,
  ensureAacEncoderSupport,
  fitAudioBufferToDuration,
} from './audioProcessor';
import type { EngineWindow, Story } from '../types/story';

export interface RenderMp4Result {
  blob: Blob;
  url: string;
  fileName: string;
  sizeBytes: number;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  durationSeconds: number;
  hasAudio: boolean;
  usedAacFallback: boolean;
}

export interface RenderMp4Options {
  canvas: HTMLCanvasElement;
  engine?: EngineWindow;
  story: Story;
  audioBuffer?: AudioBuffer | null;
  signal: AbortSignal;
  renderFrameAsync?: (frameIndex: number, tSeconds: number) => Promise<void>;
  onProgress: (progress: RenderProgress) => void;
  onWakeLockChange?: (active: boolean) => void;
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new DOMException('Render dibatalkan oleh pengguna.', 'AbortError');
  }
}

export async function checkH264Support(
  width: number,
  height: number,
  fps: number,
): Promise<{ supported: boolean; reason?: string }> {
  if (typeof window === 'undefined' || typeof (window as unknown as Record<string, unknown>).VideoEncoder !== 'function') {
    return {
      supported: false,
      reason: 'Browser ini belum mendukung WebCodecs (VideoEncoder). Gunakan Chrome, Edge, atau Safari versi terbaru.',
    };
  }

  if (width % 2 !== 0 || height % 2 !== 0) {
    return {
      supported: false,
      reason: `Resolusi ${width}×${height} tidak genap. Format H.264 memerlukan lebar dan tinggi berupa bilangan genap (misalnya 720×1280 atau 540×960).`,
    };
  }

  try {
    const bitrate = computeVideoBitrate(width, height, fps);
    const ok = await canEncodeVideo('avc', {
      width,
      height,
      quality: new Quality({ bitrate }),
    });
    if (!ok) {
      return {
        supported: false,
        reason: `Perangkat atau browser ini tidak mendukung encode H.264 pada ukuran ${width}×${height}. Coba turunkan nilai "ukuran" di JSON.`,
      };
    }
    return { supported: true };
  } catch (err) {
    return {
      supported: false,
      reason:
        err instanceof Error
          ? `Gagal memeriksa dukungan H.264: ${err.message}`
          : 'Gagal memeriksa dukungan encode H.264 di browser ini.',
    };
  }
}

async function acquireWakeLock(): Promise<WakeLockSentinel | null> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> };
    };
    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
      return null;
    }
    return await nav.wakeLock.request('screen');
  } catch {
    return null;
  }
}

function sliceAudioBuffer(buffer: AudioBuffer, startSample: number, endSample: number): AudioBuffer {
  const length = Math.max(1, endSample - startSample);
  const chunk = new AudioBuffer({
    numberOfChannels: buffer.numberOfChannels,
    length,
    sampleRate: buffer.sampleRate,
  });

  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch).subarray(startSample, endSample);
    chunk.copyToChannel(new Float32Array(src), ch);
  }

  return chunk;
}

/**
 * Renders every single frame of the story sequentially via engine.renderFrame(i)
 * using WebCodecs (H.264) and Mediabunny, optionally muxing narrator audio encoded
 * as AAC (native WebCodecs or @mediabunny/aac-encoder fallback) trimmed/padded to
 * match the exact JSON video duration.
 */
export async function renderStoryToMp4({
  canvas,
  engine,
  story,
  audioBuffer,
  signal,
  renderFrameAsync,
  onProgress,
  onWakeLockChange,
}: RenderMp4Options): Promise<RenderMp4Result> {
  if (
    !renderFrameAsync &&
    (!engine ||
      typeof engine.init !== 'function' ||
      typeof engine.setStory !== 'function' ||
      typeof engine.renderFrame !== 'function')
  ) {
    throw new Error('Mesin animasi belum siap untuk merender MP4.');
  }

  const timeline = computeStoryTimeline(story);
  const { width, height, fps } = timeline;

  const support = await checkH264Support(width, height, fps);
  if (!support.supported) {
    throw new Error(support.reason || 'Browser tidak mendukung encode MP4 H.264.');
  }

  let usedAacFallback = false;
  if (audioBuffer) {
    const aacSupport = await ensureAacEncoderSupport(
      audioBuffer.sampleRate,
      audioBuffer.numberOfChannels,
      DEFAULT_AAC_BITRATE,
    );
    if (!aacSupport.supported) {
      throw new Error(aacSupport.reason || 'Browser tidak mendukung encode audio AAC.');
    }
    usedAacFallback = aacSupport.usedFallback;
  }

  throwIfAborted(signal);

  let wakeLock: WakeLockSentinel | null = null;
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible' && !signal.aborted) {
      void acquireWakeLock().then((sentinel) => {
        if (sentinel) {
          wakeLock = sentinel;
          onWakeLockChange?.(true);
        }
      });
    }
  };

  wakeLock = await acquireWakeLock();
  onWakeLockChange?.(Boolean(wakeLock));
  document.addEventListener('visibilitychange', handleVisibilityChange);

  let output: Output<Mp4OutputFormat, BufferTarget> | null = null;
  let videoSource: CanvasSource | null = null;
  let audioSource: AudioBufferSource | null = null;
  let videoClosed = false;
  let audioClosed = false;

  try {
    let totalFrames = timeline.totalFrames;
    if (renderFrameAsync) {
      canvas.width = width;
      canvas.height = height;
      if (!totalFrames || totalFrames <= 0) {
        throw new Error('Total frame cerita harus lebih dari 0.');
      }
    } else if (engine) {
      // Ensure engine matches exact JSON resolution and FPS (never low-res preview)
      engine.init?.(width, height);
      totalFrames = engine.setStory?.(story) ?? totalFrames;
      if (!totalFrames || totalFrames <= 0) {
        throw new Error('Total frame cerita harus lebih dari 0.');
      }
    }

    const bitrate = computeVideoBitrate(width, height, fps);
    const target = new BufferTarget();
    const format = new Mp4OutputFormat({ fastStart: 'in-memory' });
    output = new Output({ format, target });

    // Mediabunny CanvasSource wraps WebCodecs VideoEncoder and awaits
    // dequeue backpressure when encodeQueueSize reaches threshold (>= 4).
    videoSource = new CanvasSource(canvas, {
      codec: 'avc',
      quality: new Quality({ bitrate }),
      keyFrameInterval: 2,
    });
    output.addVideoTrack(videoSource, { frameRate: fps });

    if (audioBuffer) {
      audioSource = new AudioBufferSource({
        codec: 'aac',
        quality: new Quality({ bitrate: DEFAULT_AAC_BITRATE }),
      });
      output.addAudioTrack(audioSource);
    }

    await output.start();

    const startTime = performance.now();
    const frameDuration = 1 / fps;
    const totalDurationSeconds = totalFrames / fps;
    onProgress(computeRenderProgress(0, totalFrames, 0));

    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(signal);

      if (renderFrameAsync) {
        await renderFrameAsync(i, i / fps);
      } else if (engine?.renderFrame) {
        engine.renderFrame(i);
      }

      // Awaiting add() enforces encoder queue backpressure so mobile RAM does not overflow
      await videoSource.add(i / fps, frameDuration);

      const elapsed = performance.now() - startTime;
      onProgress(computeRenderProgress(i + 1, totalFrames, elapsed));

      // Yield a macrotask so progress bar and Cancel button stay responsive on mobile
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }

    throwIfAborted(signal);

    videoSource.close();
    videoClosed = true;

    // Fit narrator audio to the exact JSON video duration (trim longer, pad shorter with silence)
    if (audioBuffer && audioSource) {
      const fitted = fitAudioBufferToDuration(audioBuffer, totalDurationSeconds);
      const chunkSize = fitted.sampleRate; // ~1 second chunks for clean backpressure & cancel
      for (let start = 0; start < fitted.length; start += chunkSize) {
        throwIfAborted(signal);
        const end = Math.min(start + chunkSize, fitted.length);
        const chunk = sliceAudioBuffer(fitted, start, end);
        await audioSource.add(chunk);
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
      audioSource.close();
      audioClosed = true;
    }

    await output.finalize();

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('Hasil MP4 kosong. Coba ulangi render dengan ukuran lebih kecil.');
    }

    const blob = new Blob([buffer], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);

    return {
      blob,
      url,
      fileName: buildOutputFileName(story),
      sizeBytes: buffer.byteLength,
      width,
      height,
      fps,
      totalFrames,
      durationSeconds: totalDurationSeconds,
      hasAudio: Boolean(audioBuffer),
      usedAacFallback,
    };
  } catch (err) {
    if (videoSource && !videoClosed) {
      try {
        videoSource.close();
        videoClosed = true;
      } catch {
        // ignore close error during cancel/abort
      }
    }
    if (audioSource && !audioClosed) {
      try {
        audioSource.close();
        audioClosed = true;
      } catch {
        // ignore close error during cancel/abort
      }
    }
    if (output && output.state === 'started') {
      try {
        await output.cancel();
      } catch {
        // ignore cancel error
      }
    }
    throw err;
  } finally {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    onWakeLockChange?.(false);
    if (wakeLock && !wakeLock.released) {
      try {
        await wakeLock.release();
      } catch {
        // ignore release error
      }
    }
  }
}
