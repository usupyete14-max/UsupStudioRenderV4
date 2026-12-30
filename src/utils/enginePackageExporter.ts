import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { fitAudioBufferToDuration } from './audioProcessor';
import {
  computeRenderProgress,
  computeVideoBitrate,
  type RenderProgress,
} from './renderMath';
import type { EnginePackageSandboxClient } from './enginePackageSandbox';

export interface EngineExportSupport {
  mp4VideoSupported: boolean;
  mp4AudioSupported: boolean;
  webmSupported: boolean;
  videoCodec: string | null;
  reason: string | null;
  audioReason: string | null;
}

export interface EngineExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  format: 'mp4' | 'webm';
  sizeBytes: number;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  durationSeconds: number;
  hasAudio: boolean;
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new DOMException('Render dibatalkan oleh pengguna.', 'AbortError');
  }
}

function sanitizeFileSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'video-cerita';
}

function pickAudioChannelsAndRate(audioBuffer?: AudioBuffer | null): {
  sampleRate: number;
  numberOfChannels: number;
} {
  return {
    sampleRate: audioBuffer?.sampleRate ?? 48_000,
    numberOfChannels: Math.max(1, Math.min(2, audioBuffer?.numberOfChannels ?? 2)),
  };
}

/**
 * Checks WebCodecs VideoEncoder.isConfigSupported (H.264) and
 * AudioEncoder.isConfigSupported (AAC), plus WebM MediaRecorder fallback.
 */
export async function checkEnginePackageExportSupport(
  width: number,
  height: number,
  fps: number,
  audioSampleRate = 48_000,
  audioChannels = 2,
): Promise<EngineExportSupport> {
  const webmSupported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ||
      MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ||
      MediaRecorder.isTypeSupported('video/webm'));

  const hasVideoEncoder =
    typeof window !== 'undefined' &&
    typeof VideoEncoder === 'function' &&
    typeof VideoEncoder.isConfigSupported === 'function';

  let mp4VideoSupported = false;
  let videoCodec: string | null = null;
  let reason: string | null = null;

  if (!hasVideoEncoder) {
    reason =
      'Browser ini belum mendukung WebCodecs (VideoEncoder) untuk ekspor MP4 H.264. Anda dapat menggunakan ekspor WebM atau membuka di Chrome/Edge terbaru.';
  } else if (width % 2 !== 0 || height % 2 !== 0) {
    reason = `Resolusi ${width}×${height} tidak genap. Format H.264 memerlukan lebar dan tinggi bilangan genap.`;
  } else {
    const bitrate = computeVideoBitrate(width, height, fps);
    const candidates = ['avc1.42001f', 'avc1.4d002a', 'avc1.640028', 'avc1.42E01E'];
    for (const codec of candidates) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (res.supported) {
          mp4VideoSupported = true;
          videoCodec = codec;
          break;
        }
      } catch {
        // Try next profile
      }
    }
    if (!mp4VideoSupported) {
      reason = `Perangkat atau browser ini tidak mendukung encode H.264 pada ${width}×${height}. Anda dapat mencoba ekspor WebM.`;
    }
  }

  let mp4AudioSupported = false;
  let audioReason: string | null = null;
  const hasAudioEncoder =
    typeof window !== 'undefined' &&
    typeof AudioEncoder === 'function' &&
    typeof AudioEncoder.isConfigSupported === 'function';

  if (!hasAudioEncoder) {
    audioReason = 'AudioEncoder (AAC) tidak tersedia di browser ini; MP4 akan diekspor tanpa suara atau gunakan WebM.';
  } else {
    try {
      const aacRes = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        sampleRate: audioSampleRate,
        numberOfChannels: Math.max(1, Math.min(2, audioChannels)),
        bitrate: 128_000,
      });
      mp4AudioSupported = Boolean(aacRes.supported);
      if (!mp4AudioSupported) {
        audioReason = 'Encode audio AAC tidak didukung di browser ini; MP4 akan diekspor tanpa audio AAC atau gunakan WebM.';
      }
    } catch {
      audioReason = 'Gagal memeriksa dukungan AudioEncoder (AAC) di browser ini.';
    }
  }

  return {
    mp4VideoSupported,
    mp4AudioSupported,
    webmSupported,
    videoCodec,
    reason,
    audioReason,
  };
}

/**
 * Exports a v1 sandboxed engine package frame-by-frame (t = i / fps) into MP4
 * using WebCodecs (H.264 + AAC) and mp4-muxer on the parent page.
 */
export async function exportEnginePackageToMp4(options: {
  client: EnginePackageSandboxClient;
  title: string;
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  audioBuffer?: AudioBuffer | null;
  signal: AbortSignal;
  onFrameBitmap?: (bitmap: ImageBitmap) => void;
  onProgress: (progress: RenderProgress) => void;
}): Promise<EngineExportResult> {
  const {
    client,
    title,
    width,
    height,
    fps,
    durationSeconds,
    audioBuffer,
    signal,
    onFrameBitmap,
    onProgress,
  } = options;

  const totalFrames = Math.max(1, Math.round(durationSeconds * fps));
  const audioMeta = pickAudioChannelsAndRate(audioBuffer);
  const support = await checkEnginePackageExportSupport(
    width,
    height,
    fps,
    audioMeta.sampleRate,
    audioMeta.numberOfChannels,
  );

  if (!support.mp4VideoSupported || !support.videoCodec) {
    throw new Error(
      support.reason || 'WebCodecs H.264 tidak didukung di browser ini.',
    );
  }

  const includeAudio = Boolean(audioBuffer && support.mp4AudioSupported);
  const bitrate = computeVideoBitrate(width, height, fps);

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: 'avc',
      width,
      height,
    },
    ...(includeAudio
      ? {
          audio: {
            codec: 'aac',
            sampleRate: audioMeta.sampleRate,
            numberOfChannels: audioMeta.numberOfChannels,
          },
        }
      : {}),
    fastStart: 'in-memory',
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal membuat kanvas 2D untuk ekspor MP4.');
  }

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: support.videoCodec,
    width,
    height,
    bitrate,
    framerate: fps,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (includeAudio) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      sampleRate: audioMeta.sampleRate,
      numberOfChannels: audioMeta.numberOfChannels,
      bitrate: 128_000,
    });
  }

  const startTime = performance.now();
  const frameDurationUs = Math.round(1_000_000 / fps);
  onProgress(computeRenderProgress(0, totalFrames, 0));

  try {
    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      const t = i / fps;
      const bitmap = await client.renderAt(t);
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      if (onFrameBitmap) {
        onFrameBitmap(bitmap);
      } else {
        bitmap.close();
      }

      const timestampUs = Math.round((i * 1_000_000) / fps);
      const frame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      const isKeyFrame = i % Math.max(1, Math.round(fps * 2)) === 0;
      videoEncoder.encode(frame, { keyFrame: isKeyFrame });
      frame.close();

      // Backpressure so memory remains bounded on mobile/desktop
      while (videoEncoder.encodeQueueSize > 4) {
        throwIfAborted(signal);
        if (encoderError) throw encoderError;
        await new Promise<void>((r) => window.setTimeout(r, 8));
      }

      const elapsed = performance.now() - startTime;
      onProgress(computeRenderProgress(i + 1, totalFrames, elapsed));
      await new Promise<void>((r) => window.setTimeout(r, 0));
    }

    throwIfAborted(signal);
    await videoEncoder.flush();

    if (includeAudio && audioBuffer && audioEncoder) {
      const fitted = fitAudioBufferToDuration(audioBuffer, totalFrames / fps);
      const sampleRate = fitted.sampleRate;
      const numChannels = audioMeta.numberOfChannels;
      const chunkFrames = Math.min(sampleRate, 4096);

      for (let offset = 0; offset < fitted.length; offset += chunkFrames) {
        throwIfAborted(signal);
        if (encoderError) throw encoderError;
        const framesCount = Math.min(chunkFrames, fitted.length - offset);
        const planar = new Float32Array(framesCount * numChannels);
        for (let ch = 0; ch < numChannels; ch++) {
          const srcCh = Math.min(ch, fitted.numberOfChannels - 1);
          const channelData = fitted.getChannelData(srcCh);
          planar.set(channelData.subarray(offset, offset + framesCount), ch * framesCount);
        }

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: framesCount,
          numberOfChannels: numChannels,
          timestamp: Math.round((offset * 1_000_000) / sampleRate),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();

        while (audioEncoder.encodeQueueSize > 8) {
          throwIfAborted(signal);
          await new Promise<void>((r) => window.setTimeout(r, 4));
        }
      }

      await audioEncoder.flush();
    }

    if (encoderError) throw encoderError;
    muxer.finalize();

    const buffer = (muxer.target as ArrayBufferTarget).buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('Hasil MP4 kosong.');
    }

    const blob = new Blob([buffer], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);

    return {
      blob,
      url,
      fileName: `${sanitizeFileSlug(title)}.mp4`,
      format: 'mp4',
      sizeBytes: blob.size,
      width,
      height,
      fps,
      totalFrames,
      durationSeconds: totalFrames / fps,
      hasAudio: includeAudio,
    };
  } finally {
    if (videoEncoder.state !== 'closed') {
      try {
        videoEncoder.close();
      } catch {
        // ignore
      }
    }
    if (audioEncoder && audioEncoder.state !== 'closed') {
      try {
        audioEncoder.close();
      } catch {
        // ignore
      }
    }
  }
}

/**
 * WebM fallback exporter using MediaRecorder when WebCodecs H.264/MP4 is unavailable.
 */
export async function exportEnginePackageToWebm(options: {
  client: EnginePackageSandboxClient;
  title: string;
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  signal: AbortSignal;
  onFrameBitmap?: (bitmap: ImageBitmap) => void;
  onProgress: (progress: RenderProgress) => void;
}): Promise<EngineExportResult> {
  const {
    client,
    title,
    width,
    height,
    fps,
    durationSeconds,
    signal,
    onFrameBitmap,
    onProgress,
  } = options;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Browser ini tidak mendukung MediaRecorder untuk ekspor WebM.');
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';

  const totalFrames = Math.max(1, Math.round(durationSeconds * fps));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal membuat kanvas 2D untuk ekspor WebM.');
  }

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Gagal merekam video WebM.'));
  });

  recorder.start();
  const startTime = performance.now();
  const frameIntervalMs = 1000 / fps;
  onProgress(computeRenderProgress(0, totalFrames, 0));

  try {
    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(signal);
      const t = i / fps;
      const bitmap = await client.renderAt(t);
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      if (onFrameBitmap) {
        onFrameBitmap(bitmap);
      } else {
        bitmap.close();
      }
      onProgress(computeRenderProgress(i + 1, totalFrames, performance.now() - startTime));
      await new Promise<void>((r) => window.setTimeout(r, Math.max(4, Math.round(frameIntervalMs))));
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  }

  await stopped;
  throwIfAborted(signal);

  const blob = new Blob(chunks, { type: 'video/webm' });
  const url = URL.createObjectURL(blob);

  return {
    blob,
    url,
    fileName: `${sanitizeFileSlug(title)}.webm`,
    format: 'webm',
    sizeBytes: blob.size,
    width,
    height,
    fps,
    totalFrames,
    durationSeconds: totalFrames / fps,
    hasAudio: false,
  };
}
