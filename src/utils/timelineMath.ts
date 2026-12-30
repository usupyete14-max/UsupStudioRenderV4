/**
 * Pure math and layout helpers for the multi-track Audio & SFX Timeline Editor.
 * Decoupled from React/DOM so all snapping, waveform peak bucketing, ruler ticks,
 * and clip positioning are deterministically unit-tested.
 */

export interface RulerTick {
  seconds: number;
  positionPx: number;
  isMajor: boolean;
  label: string;
}

export interface ClipBarGeometry {
  leftPx: number;
  widthPx: number;
  endSeconds: number;
  isClippedEnd: boolean;
}

export interface SnapResult {
  seconds: number;
  snappedTo: number | null;
}

export function clampClipStart(startSeconds: number, maxDurationSeconds: number): number {
  if (!Number.isFinite(startSeconds)) return 0;
  const safeMax = Number.isFinite(maxDurationSeconds) ? Math.max(0, maxDurationSeconds) : 0;
  return Math.max(0, Math.min(safeMax, startSeconds));
}

export function secondsToPixels(seconds: number, pxPerSecond: number): number {
  if (!Number.isFinite(seconds) || !Number.isFinite(pxPerSecond) || pxPerSecond <= 0) return 0;
  return Math.max(0, seconds * pxPerSecond);
}

export function pixelsToSeconds(pixels: number, pxPerSecond: number): number {
  if (!Number.isFinite(pixels) || !Number.isFinite(pxPerSecond) || pxPerSecond <= 0) return 0;
  return Math.max(0, pixels / pxPerSecond);
}

export function formatRulerTime(seconds: number, showDecimal = false): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const base = `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}`;
  if (!showDecimal) return base;
  const tenth = Math.floor((rem - whole) * 10 + 1e-6);
  return `${base}.${tenth}`;
}

export function formatTimelineTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100 + 1e-6);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(
    hundredths,
  ).padStart(2, '0')}`;
}

/**
 * Generates clean adaptive major/minor ruler ticks matching the current zoom scale.
 */
export function computeRulerTicks(totalSeconds: number, pxPerSecond: number): RulerTick[] {
  const safeTotal = Math.max(0.5, Number.isFinite(totalSeconds) ? totalSeconds : 1);
  const safeScale = Math.max(12, Number.isFinite(pxPerSecond) ? pxPerSecond : 64);

  let majorStep = 1;
  let minorDivisions = 2;

  if (safeScale < 24) {
    majorStep = 10;
    minorDivisions = 2;
  } else if (safeScale < 42) {
    majorStep = 5;
    minorDivisions = 5;
  } else if (safeScale < 80) {
    majorStep = 2;
    minorDivisions = 2;
  } else if (safeScale < 160) {
    majorStep = 1;
    minorDivisions = 2;
  } else {
    majorStep = 1;
    minorDivisions = 4;
  }

  const minorStep = majorStep / minorDivisions;
  const ticks: RulerTick[] = [];
  const totalSteps = Math.ceil(safeTotal / minorStep - 1e-6);

  for (let i = 0; i <= totalSteps; i++) {
    const t = Number((i * minorStep).toFixed(4));
    if (t > safeTotal + 1e-4) break;
    const isMajor = i % minorDivisions === 0;
    ticks.push({
      seconds: Math.min(t, safeTotal),
      positionPx: secondsToPixels(Math.min(t, safeTotal), safeScale),
      isMajor,
      label: isMajor ? formatRulerTime(t, false) : '',
    });
  }

  return ticks;
}

/**
 * Builds magnetic snap targets from scene starts, whole/half-second grid marks, and playhead.
 */
export function buildSnapTargets(
  totalSeconds: number,
  sceneStarts: number[],
  playheadSeconds: number | null = null,
  gridStepSeconds = 0.5,
): number[] {
  const set = new Set<number>([0]);
  const safeTotal = Math.max(0, Number.isFinite(totalSeconds) ? totalSeconds : 0);
  set.add(Number(safeTotal.toFixed(2)));

  for (const s of sceneStarts) {
    if (Number.isFinite(s) && s >= 0 && s <= safeTotal + 0.01) {
      set.add(Number(Math.min(safeTotal, s).toFixed(2)));
    }
  }

  if (playheadSeconds !== null && Number.isFinite(playheadSeconds) && playheadSeconds >= 0) {
    set.add(Number(Math.min(safeTotal, playheadSeconds).toFixed(2)));
  }

  if (Number.isFinite(gridStepSeconds) && gridStepSeconds > 0 && safeTotal <= 600) {
    const count = Math.floor(safeTotal / gridStepSeconds);
    for (let i = 0; i <= count; i++) {
      set.add(Number((i * gridStepSeconds).toFixed(2)));
    }
  }

  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Snaps a candidate timestamp to the closest target inside thresholdSeconds.
 */
export function snapSecondsToTargets(
  seconds: number,
  targets: number[],
  thresholdSeconds: number,
): SnapResult {
  const safeSeconds = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const safeThreshold = Math.max(0, Number.isFinite(thresholdSeconds) ? thresholdSeconds : 0);

  if (safeThreshold === 0 || targets.length === 0) {
    return { seconds: Number(safeSeconds.toFixed(2)), snappedTo: null };
  }

  let best: number | null = null;
  let bestDist = safeThreshold + 1e-9;

  for (const target of targets) {
    if (!Number.isFinite(target)) continue;
    const dist = Math.abs(target - safeSeconds);
    if (dist < bestDist) {
      bestDist = dist;
      best = target;
    }
  }

  if (best !== null) {
    return { seconds: Number(best.toFixed(2)), snappedTo: Number(best.toFixed(2)) };
  }

  return { seconds: Number(safeSeconds.toFixed(2)), snappedTo: null };
}

/**
 * Computes exact pixel geometry for a clip bar within the timeline viewport.
 */
export function computeClipBarGeometry(
  startSeconds: number,
  durationSeconds: number,
  totalSeconds: number,
  pxPerSecond: number,
): ClipBarGeometry {
  const safeStart = clampClipStart(startSeconds, totalSeconds);
  const safeDuration = Math.max(0.05, Number.isFinite(durationSeconds) ? durationSeconds : 0.05);
  const rawEnd = safeStart + safeDuration;
  const isClippedEnd = rawEnd > totalSeconds + 0.05;
  const visibleDuration = Math.max(0.05, Math.min(safeDuration, Math.max(0.05, totalSeconds - safeStart)));

  return {
    leftPx: secondsToPixels(safeStart, pxPerSecond),
    widthPx: Math.max(24, secondsToPixels(visibleDuration, pxPerSecond)),
    endSeconds: rawEnd,
    isClippedEnd,
  };
}

/**
 * Downsamples a mono PCM signal into normalized bar heights [0.06 .. 1]
 * for clean SVG waveform rendering inside timeline clips.
 */
export function computeWaveformPeaks(samples: Float32Array, barCount: number): number[] {
  const count = Math.max(1, Math.min(320, Math.round(barCount)));
  if (samples.length === 0) {
    return Array.from({ length: count }, () => 0.12);
  }

  const rawPeaks = new Array<number>(count).fill(0);
  const blockSize = samples.length / count;
  let globalMax = 0;

  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * blockSize);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((i + 1) * blockSize)));
    const step = Math.max(1, Math.floor((end - start) / 48));
    let peak = 0;

    for (let j = start; j < end; j += step) {
      const abs = Math.abs(samples[j]);
      if (abs > peak) peak = abs;
    }

    rawPeaks[i] = peak;
    if (peak > globalMax) globalMax = peak;
  }

  if (globalMax < 1e-4) {
    return Array.from({ length: count }, () => 0.08);
  }

  return rawPeaks.map((p) => {
    const norm = p / globalMax;
    return Number(Math.max(0.08, Math.min(1, norm)).toFixed(3));
  });
}

/**
 * Computes a zoom level (px/s) that fits the full video duration neatly inside containerWidthPx.
 */
export function computeFitPxPerSecond(totalSeconds: number, containerWidthPx: number): number {
  const safeDuration = Math.max(1, Number.isFinite(totalSeconds) ? totalSeconds : 1);
  const safeWidth = Math.max(240, Number.isFinite(containerWidthPx) ? containerWidthPx : 800);
  const ideal = (safeWidth - 32) / safeDuration;
  return Math.max(20, Math.min(240, Math.round(ideal)));
}
