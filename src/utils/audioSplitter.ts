import type { Shot, Story } from '../types/story';

export interface SilenceDetectOptions {
  /** 0..100 — higher means more sensitive (detects quieter/more pauses). */
  sensitivity: number;
  /** Minimum pause length in seconds before placing a cut point (default 0.35s). */
  minSilenceSeconds: number;
}

export interface AudioSegment {
  index: number;
  start: number;
  end: number;
  duration: number;
}

export type AudioPlacement =
  | {
      kind: 'silence';
      shotIndex: number;
      start: number;
      duration: number;
    }
  | {
      kind: 'segment';
      shotIndex: number;
      segmentIndex: number;
      sourceStart: number;
      sourceEnd: number;
      start: number;
      duration: number;
    };

export interface StorySegmentMatch {
  targetShotIndices: number[];
  cardShotIndices: number[];
  isMatched: boolean;
  diff: number;
  updatedStory: Story;
  placements: AudioPlacement[];
  totalDurationSeconds: number;
}

export const DEFAULT_SENSITIVITY = 50;
export const DEFAULT_MIN_SILENCE_SECONDS = 0.35;
export const MIN_CUT_GAP_SECONDS = 0.08;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Maps sensitivity slider (0..100) to an RMS dB threshold:
 * 0   -> -50 dB (only very deep silence triggers a cut)
 * 50  -> -34 dB (balanced default for clean narration)
 * 100 -> -18 dB (very sensitive, detects softer pauses)
 */
export function sensitivityToThresholdDb(sensitivity: number): number {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(sensitivity) ? sensitivity : DEFAULT_SENSITIVITY));
  return -50 + (clamped / 100) * 32;
}

export function sensitivityToLinearRms(sensitivity: number): number {
  const db = sensitivityToThresholdDb(sensitivity);
  return Math.pow(10, db / 20);
}

/**
 * Downsamples mono PCM samples into normalized peak amplitudes (0..1)
 * suitable for rendering a crisp waveform timeline.
 */
export function computeWaveformPeaks(samples: Float32Array, numBars: number): number[] {
  const barCount = Math.max(1, Math.floor(numBars));
  if (samples.length === 0) {
    return new Array<number>(barCount).fill(0);
  }

  const peaks: number[] = new Array<number>(barCount).fill(0);
  const blockSize = samples.length / barCount;
  let globalMax = 0;

  for (let i = 0; i < barCount; i++) {
    const start = Math.floor(i * blockSize);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((i + 1) * blockSize)));
    let maxAbs = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(samples[j]);
      if (abs > maxAbs) maxAbs = abs;
    }
    peaks[i] = maxAbs;
    if (maxAbs > globalMax) globalMax = maxAbs;
  }

  if (globalMax <= 1e-6) {
    return peaks;
  }

  for (let i = 0; i < barCount; i++) {
    peaks[i] = peaks[i] / globalMax;
  }
  return peaks;
}

/**
 * Detects internal silence pauses in mono PCM samples and returns sorted cut timestamps (seconds)
 * located at the midpoint of each silent interval. Leading and trailing silence are ignored so
 * empty edge segments are not created.
 */
export function detectSilenceCutPoints(
  samples: Float32Array,
  sampleRate: number,
  options: SilenceDetectOptions,
): number[] {
  if (samples.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return [];
  }

  const duration = samples.length / sampleRate;
  const minSilence = Math.max(0.05, Number.isFinite(options.minSilenceSeconds) ? options.minSilenceSeconds : DEFAULT_MIN_SILENCE_SECONDS);
  const threshold = sensitivityToLinearRms(options.sensitivity);

  const windowSize = Math.max(1, Math.floor(sampleRate * 0.02)); // 20 ms window
  const hopSize = Math.max(1, Math.floor(sampleRate * 0.01)); // 10 ms hop
  const frameCount = Math.floor((samples.length - windowSize) / hopSize) + 1;

  if (frameCount <= 2) {
    return [];
  }

  const isSilent: boolean[] = new Array<boolean>(frameCount);
  let firstSpeech = -1;
  let lastSpeech = -1;

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSize;
    let sumSq = 0;
    for (let j = 0; j < windowSize; j++) {
      const s = samples[start + j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / windowSize);
    const silent = rms < threshold;
    isSilent[f] = silent;
    if (!silent) {
      if (firstSpeech === -1) firstSpeech = f;
      lastSpeech = f;
    }
  }

  // All silence or only a single speech window -> no internal pauses
  if (firstSpeech === -1 || lastSpeech <= firstSpeech) {
    return [];
  }

  const rawCuts: number[] = [];
  let runStart = -1;

  for (let f = firstSpeech; f <= lastSpeech; f++) {
    if (isSilent[f]) {
      if (runStart === -1) runStart = f;
    } else if (runStart !== -1) {
      const silenceStartSec = (runStart * hopSize) / sampleRate;
      const silenceEndSec = (f * hopSize + windowSize * 0.5) / sampleRate;
      if (silenceEndSec - silenceStartSec >= minSilence) {
        rawCuts.push((silenceStartSec + silenceEndSec) / 2);
      }
      runStart = -1;
    }
  }

  // Keep cuts strictly inside bounds and separated by MIN_CUT_GAP_SECONDS
  const cuts: number[] = [];
  for (const t of rawCuts) {
    const rounded = round2(t);
    if (rounded <= MIN_CUT_GAP_SECONDS || rounded >= duration - MIN_CUT_GAP_SECONDS) {
      continue;
    }
    if (cuts.length === 0 || rounded - cuts[cuts.length - 1] >= MIN_CUT_GAP_SECONDS) {
      cuts.push(rounded);
    }
  }

  return cuts;
}

export function normalizeCutPoints(
  cutPoints: number[],
  durationSeconds: number,
  minGap = MIN_CUT_GAP_SECONDS,
): number[] {
  const safeDuration = Math.max(0, Number.isFinite(durationSeconds) ? durationSeconds : 0);
  if (safeDuration <= minGap * 2) return [];

  const sorted = cutPoints
    .filter((t) => Number.isFinite(t))
    .map((t) => round2(Math.max(minGap, Math.min(safeDuration - minGap, t))))
    .sort((a, b) => a - b);

  const result: number[] = [];
  for (const t of sorted) {
    if (result.length === 0 || t - result[result.length - 1] >= minGap) {
      result.push(t);
    }
  }
  return result;
}

export function buildSegmentsFromCutPoints(
  cutPoints: number[],
  durationSeconds: number,
): AudioSegment[] {
  const safeDuration = Math.max(0, Number.isFinite(durationSeconds) ? durationSeconds : 0);
  const validCuts = normalizeCutPoints(cutPoints, safeDuration);
  const boundaries = [0, ...validCuts, safeDuration];
  const segments: AudioSegment[] = [];

  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    segments.push({
      index: i,
      start,
      end,
      duration: Math.max(0, end - start),
    });
  }

  return segments;
}

export function moveCutPoint(
  cutPoints: number[],
  index: number,
  nextTime: number,
  durationSeconds: number,
  minGap = MIN_CUT_GAP_SECONDS,
): number[] {
  if (index < 0 || index >= cutPoints.length) return cutPoints;
  const lowerBound = index === 0 ? minGap : cutPoints[index - 1] + minGap;
  const upperBound = index === cutPoints.length - 1 ? durationSeconds - minGap : cutPoints[index + 1] - minGap;
  if (upperBound < lowerBound) return cutPoints;

  const clamped = round2(Math.max(lowerBound, Math.min(upperBound, nextTime)));
  const copy = [...cutPoints];
  copy[index] = clamped;
  return copy;
}

export function addCutPoint(
  cutPoints: number[],
  time: number,
  durationSeconds: number,
  minGap = MIN_CUT_GAP_SECONDS,
): number[] {
  if (!Number.isFinite(time) || durationSeconds <= minGap * 2) return cutPoints;
  const candidate = round2(Math.max(minGap, Math.min(durationSeconds - minGap, time)));

  for (const existing of cutPoints) {
    if (Math.abs(existing - candidate) < minGap) {
      return cutPoints;
    }
  }

  return [...cutPoints, candidate].sort((a, b) => a - b);
}

export function removeCutPoint(cutPoints: number[], index: number): number[] {
  if (index < 0 || index >= cutPoints.length) return cutPoints;
  return cutPoints.filter((_, i) => i !== index);
}

/**
 * Merges segment `leftSegmentIndex` with `leftSegmentIndex + 1` by removing the cut between them.
 */
export function mergeSegments(cutPoints: number[], leftSegmentIndex: number): number[] {
  return removeCutPoint(cutPoints, leftSegmentIndex);
}

/**
 * Splits a segment in half by inserting a new cut point at its midpoint.
 */
export function splitSegment(
  cutPoints: number[],
  segmentIndex: number,
  durationSeconds: number,
  minGap = MIN_CUT_GAP_SECONDS,
): number[] {
  const segments = buildSegmentsFromCutPoints(cutPoints, durationSeconds);
  const target = segments[segmentIndex];
  if (!target || target.duration < minGap * 2) return cutPoints;
  const midpoint = (target.start + target.end) / 2;
  return addCutPoint(cutPoints, midpoint, durationSeconds, minGap);
}

export function isCardShot(shot: Shot): boolean {
  return shot.kartu === 'intro' || shot.kartu === 'outro';
}

export function getAssignableShotIndices(shots: Shot[]): number[] {
  const indices: number[] = [];
  for (let i = 0; i < shots.length; i++) {
    if (!isCardShot(shots[i])) {
      indices.push(i);
    }
  }
  return indices;
}

/**
 * Maps audio segments sequentially onto non-card story shots.
 * Intro and outro card shots keep their original duration unchanged and receive
 * silent audio gaps in the assembled timeline.
 */
export function matchSegmentsToStory(
  story: Story,
  segments: AudioSegment[],
): StorySegmentMatch {
  const targetShotIndices: number[] = [];
  const cardShotIndices: number[] = [];

  for (let i = 0; i < story.shots.length; i++) {
    if (isCardShot(story.shots[i])) {
      cardShotIndices.push(i);
    } else {
      targetShotIndices.push(i);
    }
  }

  const isMatched = segments.length === targetShotIndices.length && targetShotIndices.length > 0;
  const diff = segments.length - targetShotIndices.length;

  const placements: AudioPlacement[] = [];
  const nextShots: Shot[] = [];
  let cursor = 0;
  let segPtr = 0;

  for (let i = 0; i < story.shots.length; i++) {
    const shot = story.shots[i];
    if (isCardShot(shot)) {
      const cardDur = Math.max(0.1, round2(shot.durasi));
      nextShots.push({ ...shot, durasi: cardDur });
      placements.push({
        kind: 'silence',
        shotIndex: i,
        start: round2(cursor),
        duration: cardDur,
      });
      cursor = round2(cursor + cardDur);
    } else {
      const seg = segments[segPtr];
      if (seg) {
        const segDur = Math.max(0.2, round2(seg.duration));
        nextShots.push({ ...shot, durasi: segDur });
        placements.push({
          kind: 'segment',
          shotIndex: i,
          segmentIndex: seg.index,
          sourceStart: seg.start,
          sourceEnd: seg.end,
          start: round2(cursor),
          duration: segDur,
        });
        cursor = round2(cursor + segDur);
      } else {
        const fallbackDur = Math.max(0.1, round2(shot.durasi));
        nextShots.push({ ...shot, durasi: fallbackDur });
        placements.push({
          kind: 'silence',
          shotIndex: i,
          start: round2(cursor),
          duration: fallbackDur,
        });
        cursor = round2(cursor + fallbackDur);
      }
      segPtr++;
    }
  }

  return {
    targetShotIndices,
    cardShotIndices,
    isMatched,
    diff,
    updatedStory: {
      ...story,
      shots: nextShots,
    },
    placements,
    totalDurationSeconds: round2(cursor),
  };
}
