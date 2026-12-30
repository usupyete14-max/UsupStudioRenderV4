import { Quality, canEncodeAudio } from 'mediabunny';
import {
  clampSfxStartSeconds,
  clampVolume,
  copySamplesToTargetLength,
  isSupportedAudioFile,
  mixAudioTracksToChannel,
  resampleLinear,
} from './audioHelpers';

export const DEFAULT_AAC_BITRATE = 128_000;

export interface NarratorAudioAsset {
  fileName: string;
  sizeBytes: number;
  url: string;
  durationSeconds: number;
  sampleRate: number;
  numberOfChannels: number;
  buffer: AudioBuffer;
}

export interface SfxAudioClip {
  id: string;
  asset: NarratorAudioAsset;
  startSeconds: number;
  volume: number;
  muted?: boolean;
}

export interface NarratorMixOptions {
  offsetSeconds?: number;
  volume?: number;
  muted?: boolean;
}

let aacPolyfillRegistered = false;

/**
 * Decodes an uploaded MP3, M4A, or WAV file using Web Audio API
 * to obtain exact duration and PCM AudioBuffer for preview and AAC muxing.
 */
export async function decodeAudioFile(file: File): Promise<NarratorAudioAsset> {
  if (!isSupportedAudioFile(file.name, file.type)) {
    throw new Error('Format file belum didukung. Pilih file audio MP3, M4A, atau WAV.');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error('Browser ini tidak mendukung pemrosesan audio (Web Audio API).');
  }

  const arrayBuffer = await file.arrayBuffer();
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;

  try {
    decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    throw new Error('Gagal membaca file audio. Pastikan file tidak rusak dan berformat MP3, M4A, atau WAV.');
  } finally {
    try {
      await ctx.close();
    } catch {
      // ignore close error
    }
  }

  const url = URL.createObjectURL(file);

  return {
    fileName: file.name,
    sizeBytes: file.size,
    url,
    durationSeconds: decoded.duration,
    sampleRate: decoded.sampleRate,
    numberOfChannels: Math.max(1, Math.min(2, decoded.numberOfChannels)),
    buffer: decoded,
  };
}

/**
 * Ensures Mediabunny can encode AAC audio.
 * Uses native WebCodecs AAC when available; falls back to @mediabunny/aac-encoder otherwise.
 */
export async function ensureAacEncoderSupport(
  sampleRate: number,
  numberOfChannels: number,
  bitrate = DEFAULT_AAC_BITRATE,
): Promise<{ supported: boolean; usedFallback: boolean; reason?: string }> {
  const safeChannels = Math.max(1, Math.min(2, numberOfChannels));
  const safeRate = Math.max(8000, sampleRate);
  const quality = new Quality({ bitrate });

  try {
    const nativeOk = await canEncodeAudio('aac', {
      numberOfChannels: safeChannels,
      sampleRate: safeRate,
      quality,
    });
    if (nativeOk) {
      return { supported: true, usedFallback: false };
    }
  } catch {
    // Fall through to @mediabunny/aac-encoder
  }

  try {
    if (!aacPolyfillRegistered) {
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
      registerAacEncoder();
      aacPolyfillRegistered = true;
    }

    const fallbackOk = await canEncodeAudio('aac', {
      numberOfChannels: safeChannels,
      sampleRate: safeRate,
      quality,
    });

    if (fallbackOk) {
      return { supported: true, usedFallback: true };
    }

    return {
      supported: false,
      usedFallback: true,
      reason: 'Browser ini tidak mendukung encode audio AAC baik bawaan maupun lewat modul cadangan.',
    };
  } catch (err) {
    return {
      supported: false,
      usedFallback: true,
      reason:
        err instanceof Error
          ? `Gagal memuat encoder AAC: ${err.message}`
          : 'Gagal memuat encoder AAC untuk menggabungkan suara.',
    };
  }
}

/**
 * Produces an AudioBuffer whose length matches targetDurationSeconds exactly:
 * longer audio is trimmed, shorter audio is padded with digital silence.
 */
export function fitAudioBufferToDuration(
  source: AudioBuffer,
  targetDurationSeconds: number,
): AudioBuffer {
  const sampleRate = source.sampleRate;
  const numberOfChannels = Math.max(1, Math.min(2, source.numberOfChannels));
  const targetLength = Math.max(1, Math.round(targetDurationSeconds * sampleRate));

  const fitted = new AudioBuffer({
    numberOfChannels,
    length: targetLength,
    sampleRate,
  });

  for (let ch = 0; ch < numberOfChannels; ch++) {
    const srcData = source.getChannelData(ch);
    const trimmedOrPadded = copySamplesToTargetLength(srcData, targetLength);
    fitted.copyToChannel(trimmedOrPadded as Float32Array<ArrayBuffer>, ch);
  }

  return fitted;
}

/**
 * Mixes a multi-channel AudioBuffer down to a single mono Float32Array
 * for silence detection and waveform visualization.
 */
export function mixBufferToMono(buffer: AudioBuffer): Float32Array {
  const length = buffer.length;
  const channels = buffer.numberOfChannels;
  if (channels <= 1) {
    return new Float32Array(buffer.getChannelData(0));
  }

  const mono = new Float32Array(length);
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      mono[i] += data[i];
    }
  }

  const inv = 1 / channels;
  for (let i = 0; i < length; i++) {
    mono[i] *= inv;
  }
  return mono;
}

/**
 * Builds a single arranged AudioBuffer placing each audio segment at its target
 * timeline position and leaving digital silence during intro/outro cards.
 */
export function buildArrangedAudioBuffer(
  source: AudioBuffer,
  placements: Array<
    | { kind: 'silence'; start: number; duration: number }
    | { kind: 'segment'; sourceStart: number; sourceEnd: number; start: number; duration: number }
  >,
  totalDurationSeconds: number,
): AudioBuffer {
  const sampleRate = source.sampleRate;
  const numberOfChannels = Math.max(1, Math.min(2, source.numberOfChannels));
  const totalSamples = Math.max(1, Math.round(totalDurationSeconds * sampleRate));
  const arranged = new AudioBuffer({
    numberOfChannels,
    length: totalSamples,
    sampleRate,
  });

  const fadeSamples = Math.min(Math.floor(sampleRate * 0.005), 256); // 5ms click-free fade

  for (const placement of placements) {
    if (placement.kind !== 'segment') continue;

    const dstStart = Math.max(0, Math.round(placement.start * sampleRate));
    const maxDstLen = Math.max(0, Math.min(Math.round(placement.duration * sampleRate), totalSamples - dstStart));
    const srcStart = Math.max(0, Math.round(placement.sourceStart * sampleRate));
    const srcEnd = Math.min(source.length, Math.round(placement.sourceEnd * sampleRate));
    const copyLen = Math.max(0, Math.min(srcEnd - srcStart, maxDstLen));

    if (copyLen <= 0) continue;

    for (let ch = 0; ch < numberOfChannels; ch++) {
      const src = source.getChannelData(ch);
      const segmentSamples = new Float32Array(copyLen);
      segmentSamples.set(src.subarray(srcStart, srcStart + copyLen), 0);

      // Tiny linear edge fade to prevent pops at cut boundaries
      const edge = Math.min(fadeSamples, Math.floor(copyLen / 2));
      for (let i = 0; i < edge; i++) {
        const gain = i / edge;
        segmentSamples[i] *= gain;
        segmentSamples[copyLen - 1 - i] *= gain;
      }

      arranged.copyToChannel(segmentSamples as Float32Array<ArrayBuffer>, ch, dstStart);
    }
  }

  return arranged;
}

/**
 * Encodes an AudioBuffer into a 16-bit PCM WAV Blob so the browser's <audio>
 * preview player can play the exact arranged timeline without a server.
 */
export function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.max(1, Math.min(2, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Mixes an optional narrator AudioBuffer together with zero or more SFX clips
 * (each with its own startSeconds and volume 0..1) into a single AudioBuffer
 * matching totalDurationSeconds for AAC muxing during MP4 rendering.
 */
export function buildMixedAudioBuffer(
  narrationBuffer: AudioBuffer | null,
  sfxClips: SfxAudioClip[],
  totalDurationSeconds: number,
  fallbackSampleRate = 48_000,
  narratorOptions?: NarratorMixOptions,
): AudioBuffer | null {
  const effectiveNarratorBuffer = narratorOptions?.muted ? null : narrationBuffer;
  const activeSfxClips = sfxClips.filter((c) => !c.muted && clampVolume(c.volume) > 0);
  if (!effectiveNarratorBuffer && activeSfxClips.length === 0) return null;

  const sampleRate =
    effectiveNarratorBuffer?.sampleRate ??
    activeSfxClips[0]?.asset.sampleRate ??
    fallbackSampleRate;

  const maxChannels = Math.max(
    effectiveNarratorBuffer?.numberOfChannels ?? 0,
    ...activeSfxClips.map((c) => c.asset.numberOfChannels),
  );
  const numberOfChannels = Math.max(1, Math.min(2, maxChannels || 1));
  const totalSamples = Math.max(1, Math.round(totalDurationSeconds * sampleRate));

  const mixed = new AudioBuffer({
    numberOfChannels,
    length: totalSamples,
    sampleRate,
  });

  const channelBuffers: Float32Array[] = Array.from(
    { length: numberOfChannels },
    () => new Float32Array(totalSamples),
  );

  const narratorVol = clampVolume(narratorOptions?.volume ?? 1);
  if (effectiveNarratorBuffer && narratorVol > 0) {
    const narratorStartSec = clampSfxStartSeconds(
      narratorOptions?.offsetSeconds ?? 0,
      totalDurationSeconds,
    );
    const narratorStartSample = Math.max(0, Math.round(narratorStartSec * sampleRate));
    for (let ch = 0; ch < numberOfChannels; ch++) {
      const srcCh = Math.min(ch, effectiveNarratorBuffer.numberOfChannels - 1);
      const srcData = effectiveNarratorBuffer.getChannelData(srcCh);
      mixAudioTracksToChannel(channelBuffers[ch], srcData, narratorStartSample, narratorVol);
    }
  }

  for (const clip of activeSfxClips) {
    const vol = clampVolume(clip.volume);
    const startSec = clampSfxStartSeconds(clip.startSeconds, totalDurationSeconds);
    const startSample = Math.max(0, Math.round(startSec * sampleRate));
    const sfxBuf = clip.asset.buffer;

    for (let ch = 0; ch < numberOfChannels; ch++) {
      const srcCh = Math.min(ch, sfxBuf.numberOfChannels - 1);
      const rawSrc = sfxBuf.getChannelData(srcCh);
      const resampled = resampleLinear(rawSrc, sfxBuf.sampleRate, sampleRate);
      mixAudioTracksToChannel(channelBuffers[ch], resampled, startSample, vol);
    }
  }

  for (let ch = 0; ch < numberOfChannels; ch++) {
    mixed.copyToChannel(channelBuffers[ch] as Float32Array<ArrayBuffer>, ch);
  }

  return mixed;
}


