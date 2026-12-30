const ALLOWED_EXTENSIONS = ['.mp3', '.m4a', '.wav'] as const;
const ALLOWED_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
] as const;

export interface DurationComparison {
  audioSeconds: number;
  videoSeconds: number;
  diffSeconds: number;
  absDiffSeconds: number;
  needsWarning: boolean;
  relation: 'longer' | 'shorter' | 'match';
  warningMessage: string | null;
}

export function isSupportedAudioFile(fileName: string, mimeType = ''): boolean {
  const lowerName = fileName.trim().toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (hasValidExt) return true;

  const lowerMime = mimeType.trim().toLowerCase();
  if (!lowerMime) return false;
  return ALLOWED_MIME_TYPES.some((m) => lowerMime === m || lowerMime.startsWith(`${m};`));
}

export function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0.0 dtk';
  if (seconds < 60) {
    return `${seconds.toFixed(1)} dtk`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds - mins * 60;
  return `${mins} mnt ${rem.toFixed(1)} dtk`;
}

/**
 * Compares narrator audio duration against story video duration.
 * Emits a clear Indonesian warning whenever the absolute difference exceeds 1 second.
 */
export function compareAudioVideoDuration(
  audioSeconds: number,
  videoSeconds: number,
): DurationComparison {
  const safeAudio = Math.max(0, Number.isFinite(audioSeconds) ? audioSeconds : 0);
  const safeVideo = Math.max(0, Number.isFinite(videoSeconds) ? videoSeconds : 0);
  const diffSeconds = safeAudio - safeVideo;
  const absDiffSeconds = Math.abs(diffSeconds);
  const needsWarning = absDiffSeconds > 1.0 + 1e-6;

  let relation: DurationComparison['relation'] = 'match';
  let warningMessage: string | null = null;

  if (diffSeconds > 0.05) {
    relation = 'longer';
    if (needsWarning) {
      warningMessage = `Audio lebih panjang ${absDiffSeconds.toFixed(1)} dtk dari video. Bagian akhir audio akan dipotong saat render.`;
    }
  } else if (diffSeconds < -0.05) {
    relation = 'shorter';
    if (needsWarning) {
      warningMessage = `Audio lebih pendek ${absDiffSeconds.toFixed(1)} dtk dari video. Bagian akhir video akan dibiarkan hening.`;
    }
  }

  return {
    audioSeconds: safeAudio,
    videoSeconds: safeVideo,
    diffSeconds,
    absDiffSeconds,
    needsWarning,
    relation,
    warningMessage,
  };
}

/**
 * Copies source PCM samples into a target-length Float32Array.
 * Longer audio is truncated; shorter audio is zero-padded (digital silence).
 */
export function copySamplesToTargetLength(
  source: Float32Array,
  targetLength: number,
): Float32Array {
  const safeLength = Math.max(0, Math.round(targetLength));
  const out = new Float32Array(safeLength);
  const copyCount = Math.min(source.length, safeLength);
  if (copyCount > 0) {
    out.set(source.subarray(0, copyCount), 0);
  }
  return out;
}

export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1;
  return Math.max(0, Math.min(1, volume));
}

export function clampSfxStartSeconds(
  startSeconds: number,
  maxDurationSeconds: number,
): number {
  if (!Number.isFinite(startSeconds)) return 0;
  const safeMax = Number.isFinite(maxDurationSeconds) ? Math.max(0, maxDurationSeconds) : 0;
  return Math.max(0, Math.min(safeMax, startSeconds));
}

/**
 * Linearly resamples a mono PCM channel from sourceRate to targetRate so SFX
 * clips with different sample rates mix accurately without pitch shift.
 */
export function resampleLinear(
  source: Float32Array,
  sourceRate: number,
  targetRate: number,
): Float32Array {
  if (source.length === 0) return new Float32Array(0);
  if (!Number.isFinite(sourceRate) || !Number.isFinite(targetRate) || sourceRate <= 0 || targetRate <= 0) {
    return new Float32Array(source);
  }
  if (Math.round(sourceRate) === Math.round(targetRate)) {
    return new Float32Array(source);
  }

  const ratio = sourceRate / targetRate;
  const outLength = Math.max(1, Math.round(source.length / ratio));
  const out = new Float32Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = source[Math.min(idx, source.length - 1)];
    const s1 = source[Math.min(idx + 1, source.length - 1)];
    out[i] = s0 + (s1 - s0) * frac;
  }

  return out;
}

/**
 * Mixes source PCM samples into target starting at startSample with gain,
 * clamping each written sample to [-1, 1] to prevent digital clipping.
 */
export function mixAudioTracksToChannel(
  target: Float32Array,
  source: Float32Array,
  startSample: number,
  gain: number,
): Float32Array {
  const safeGain = clampVolume(gain);
  if (safeGain <= 0 || source.length === 0 || target.length === 0) return target;

  const offset = Math.round(startSample);
  const startDst = Math.max(0, offset);
  const endDst = Math.min(target.length, offset + source.length);

  for (let dstIdx = startDst; dstIdx < endDst; dstIdx++) {
    const srcIdx = dstIdx - offset;
    const mixed = target[dstIdx] + source[srcIdx] * safeGain;
    target[dstIdx] = mixed > 1 ? 1 : mixed < -1 ? -1 : mixed;
  }

  return target;
}

