export interface BeatDetectionResult {
  bpm: number;
  beats: number[];
  onsetStrength: number[];
  hopSeconds: number;
}

const LOWPASS_CUTOFF_HZ = 150;
const HOP_SECONDS = 0.01; // 10 ms per energy frame
const MIN_BPM = 60;
const MAX_BPM = 190;

/**
 * Pure-JS 2-pole Butterworth lowpass filter fallback (used when OfflineAudioContext
 * is unavailable, e.g., Node unit tests).
 */
export function applyLowpassFilterFallback(
  samples: Float32Array,
  sampleRate: number,
  cutoffHz = LOWPASS_CUTOFF_HZ,
): Float32Array {
  if (samples.length === 0 || sampleRate <= 0) return new Float32Array(0);
  const clampedCutoff = Math.min(cutoffHz, sampleRate * 0.45);
  const omega = (2 * Math.PI * clampedCutoff) / sampleRate;
  const sinW = Math.sin(omega);
  const cosW = Math.cos(omega);
  const q = Math.SQRT1_2; // Butterworth Q = 0.7071
  const alpha = sinW / (2 * q);

  const a0 = 1 + alpha;
  const b0 = ((1 - cosW) / 2) / a0;
  const b1 = (1 - cosW) / a0;
  const b2 = b0;
  const a1 = (-2 * cosW) / a0;
  const a2 = (1 - alpha) / a0;

  const out = new Float32Array(samples.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

/**
 * Estimates BPM and beat timestamps from a mono lowpass-filtered signal using:
 * - RMS energy in 10 ms hops
 * - Half-wave rectified onset strength (energy[k] - energy[k - 1])
 * - Autocorrelation across [60..190] BPM
 * - Adaptive local threshold peak-picking for beat timestamps
 */
export function analyzeBeatsFromLowpassSamples(
  samples: Float32Array,
  sampleRate: number,
): BeatDetectionResult {
  if (samples.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return { bpm: 0, beats: [], onsetStrength: [], hopSeconds: HOP_SECONDS };
  }

  const hopSamples = Math.max(1, Math.round(sampleRate * HOP_SECONDS));
  const frameCount = Math.floor(samples.length / hopSamples);
  if (frameCount < 20) {
    return { bpm: 0, beats: [], onsetStrength: [], hopSeconds: HOP_SECONDS };
  }

  // 1. Energy per 10 ms frame
  const energy = new Float32Array(frameCount);
  let maxEnergy = 0;
  for (let k = 0; k < frameCount; k++) {
    const start = k * hopSamples;
    let sumSq = 0;
    for (let i = 0; i < hopSamples; i++) {
      const s = samples[start + i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / hopSamples);
    energy[k] = rms;
    if (rms > maxEnergy) maxEnergy = rms;
  }

  if (maxEnergy < 1e-5) {
    return { bpm: 0, beats: [], onsetStrength: [], hopSeconds: HOP_SECONDS };
  }

  // 2. Half-wave rectified onset envelope from 10 ms energy
  const onset = new Float32Array(frameCount);
  let maxOnset = 0;
  for (let k = 1; k < frameCount; k++) {
    const diff = energy[k] - energy[k - 1];
    if (diff > 0) {
      onset[k] = diff;
      if (diff > maxOnset) maxOnset = diff;
    }
  }

  if (maxOnset < 1e-6) {
    return { bpm: 0, beats: [], onsetStrength: [], hopSeconds: HOP_SECONDS };
  }

  // Light smoothing & normalization to [0, 1]
  const normOnset = new Float32Array(frameCount);
  for (let k = 0; k < frameCount; k++) {
    normOnset[k] = onset[k] / maxOnset;
  }

  // 3. BPM estimation via autocorrelation over [MIN_BPM..MAX_BPM]
  const minLag = Math.max(10, Math.round(60 / MAX_BPM / HOP_SECONDS)); // ~32 frames
  const maxLag = Math.min(
    Math.floor(frameCount / 2),
    Math.round(60 / MIN_BPM / HOP_SECONDS), // ~100 frames
  );

  let bestLag = 50; // fallback 120 BPM
  let bestScore = -1;

  if (maxLag > minLag) {
    // Limit autocorrelation analysis window to first 90s for speed on long tracks
    const acLen = Math.min(frameCount, 9000);
    for (let lag = minLag; lag <= maxLag; lag++) {
      let sum = 0;
      const limit = acLen - lag;
      if (limit <= 0) continue;
      for (let k = 0; k < limit; k++) {
        sum += normOnset[k] * normOnset[k + lag];
      }
      const meanCorr = sum / limit;
      // Gentle Gaussian tempo prior centered at 118 BPM to reduce half/double-time errors
      const candBpm = 60 / (lag * HOP_SECONDS);
      const octaveDist = Math.log2(candBpm / 118);
      const weight = Math.exp(-0.5 * (octaveDist / 0.72) ** 2);
      const score = meanCorr * (0.65 + 0.35 * weight);
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag;
      }
    }
  }

  const bpm = bestScore > 1e-4 ? Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(60 / (bestLag * HOP_SECONDS)))) : 0;

  // 4. Adaptive threshold onset peak picking for beat timestamps
  const halfWin = 50; // +/- 0.5s local window
  const expectedPeriodSec = bpm > 0 ? 60 / bpm : 0.5;
  const minGapFrames = Math.max(25, Math.round((expectedPeriodSec * 0.58) / HOP_SECONDS));
  const beats: number[] = [];
  let lastBeatFrame = -minGapFrames;

  // Global energy floor to ignore silence
  let globalMean = 0;
  for (let k = 0; k < frameCount; k++) globalMean += normOnset[k];
  globalMean /= frameCount;

  // Prefix sums for O(N) moving mean & variance
  const pSum = new Float64Array(frameCount + 1);
  const pSumSq = new Float64Array(frameCount + 1);
  for (let k = 0; k < frameCount; k++) {
    pSum[k + 1] = pSum[k] + normOnset[k];
    pSumSq[k + 1] = pSumSq[k] + normOnset[k] * normOnset[k];
  }

  for (let k = 1; k < frameCount - 1; k++) {
    const val = normOnset[k];
    if (val < normOnset[k - 1] || val < normOnset[k + 1]) continue;
    if (val < Math.max(0.08, globalMean * 1.45)) continue;

    const lo = Math.max(0, k - halfWin);
    const hi = Math.min(frameCount, k + halfWin + 1);
    const cnt = hi - lo;
    const mean = (pSum[hi] - pSum[lo]) / cnt;
    const variance = Math.max(0, (pSumSq[hi] - pSumSq[lo]) / cnt - mean * mean);
    const std = Math.sqrt(variance);
    const threshold = mean + std * 1.15;

    if (val >= threshold && k - lastBeatFrame >= minGapFrames) {
      beats.push(Number((k * HOP_SECONDS).toFixed(2)));
      lastBeatFrame = k;
    }
  }

  return {
    bpm,
    beats,
    onsetStrength: Array.from(normOnset),
    hopSeconds: HOP_SECONDS,
  };
}

/**
 * Detects beats from a decoded Web Audio AudioBuffer using an OfflineAudioContext
 * lowpass filter at 150 Hz, 10 ms energy onset envelope, and BPM autocorrelation.
 */
export async function detectBeatsWebAudio(
  audioBuffer: AudioBuffer,
): Promise<BeatDetectionResult> {
  const sampleRate = audioBuffer.sampleRate || 44100;
  const duration = audioBuffer.duration;
  if (!Number.isFinite(duration) || duration <= 0.2) {
    return { bpm: 0, beats: [], onsetStrength: [], hopSeconds: HOP_SECONDS };
  }

  // Downsample lowpassed output to 4 kHz to keep memory & CPU tiny while preserving 150 Hz cleanly
  const targetSr = 4000;
  const targetLength = Math.max(1, Math.ceil(duration * targetSr));

  const OfflineCtx =
    typeof window !== 'undefined'
      ? window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext
      : undefined;

  if (OfflineCtx) {
    try {
      const offline = new OfflineCtx(1, targetLength, targetSr);
      const source = offline.createBufferSource();
      source.buffer = audioBuffer;

      const lowpass = offline.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = LOWPASS_CUTOFF_HZ;
      lowpass.Q.value = Math.SQRT1_2;

      source.connect(lowpass);
      lowpass.connect(offline.destination);
      source.start(0);

      const filtered = await offline.startRendering();
      return analyzeBeatsFromLowpassSamples(
        filtered.getChannelData(0),
        filtered.sampleRate,
      );
    } catch {
      // Fall through to pure-JS lowpass filter fallback
    }
  }

  // Fallback: mix channels to mono and apply 2-pole Butterworth lowpass at 150 Hz
  const len = audioBuffer.length;
  const mono = new Float32Array(len);
  const channels = audioBuffer.numberOfChannels || 1;
  for (let c = 0; c < channels; c++) {
    const ch = audioBuffer.getChannelData(c);
    for (let i = 0; i < len; i++) mono[i] += ch[i] / channels;
  }
  const filtered = applyLowpassFilterFallback(mono, sampleRate, LOWPASS_CUTOFF_HZ);
  return analyzeBeatsFromLowpassSamples(filtered, sampleRate);
}
