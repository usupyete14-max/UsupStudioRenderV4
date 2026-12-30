import type { Story } from '../types/story';

export type PreviewQuality = 'full' | '360p' | '180p' | '144p' | '90p';
export type PreviewFpsCap = 'native' | 12 | 6;

export interface PreviewQualityOption {
  id: PreviewQuality;
  label: string;
  shortLabel: string;
  targetWidth: number | null;
}

export const PREVIEW_QUALITY_OPTIONS: PreviewQualityOption[] = [
  { id: 'full', label: 'Penuh (JSON)', shortLabel: 'Penuh', targetWidth: null },
  { id: '360p', label: 'Sedang (360×640)', shortLabel: '360p', targetWidth: 360 },
  { id: '180p', label: 'Ringan (180×320)', shortLabel: '180p', targetWidth: 180 },
  { id: '144p', label: 'Hemat (144×256)', shortLabel: '144p', targetWidth: 144 },
  { id: '90p', label: 'Super Ringan (90×160)', shortLabel: '90p', targetWidth: 90 },
];

export interface PreviewFpsOption {
  id: PreviewFpsCap;
  label: string;
  shortLabel: string;
}

export const PREVIEW_FPS_OPTIONS: PreviewFpsOption[] = [
  { id: 'native', label: 'Sesuai FPS JSON', shortLabel: 'Asli' },
  { id: 12, label: 'Batasi 12 FPS (hemat CPU)', shortLabel: '12 FPS' },
  { id: 6, label: 'Batasi 6 FPS (paling ringan)', shortLabel: '6 FPS' },
];

export interface RenderProgress {
  frame: number;
  totalFrames: number;
  percent: number;
  elapsedMs: number;
  etaSeconds: number | null;
}

/**
 * Computes effective preview render rate (never exceeding JSON fps).
 */
export function computeEffectivePreviewFps(jsonFps: number, cap: PreviewFpsCap): number {
  const safeFps = Math.max(1, jsonFps);
  if (cap === 'native') return safeFps;
  return Math.min(safeFps, cap);
}

/**
 * Returns minimum milliseconds between preview frame draws when throttling FPS.
 * Returns 0 when running at native JSON FPS so every JSON frame boundary renders immediately.
 */
export function computeMinPreviewIntervalMs(jsonFps: number, cap: PreviewFpsCap): number {
  if (cap === 'native' || jsonFps <= cap) return 0;
  return 1000 / cap;
}

/**
 * Computes the frame index corresponding to real elapsed playback time.
 * Skips behind frames naturally so playback stays synchronized to wall-clock speed.
 */
export function computePlaybackFrame(
  elapsedMs: number,
  fps: number,
  totalFrames: number,
  loop = true,
): number {
  if (totalFrames <= 0) return 0;
  const safeFps = Math.max(1, fps);
  const safeElapsed = Math.max(0, elapsedMs);
  const rawFrame = Math.floor((safeElapsed / 1000) * safeFps);
  if (loop) {
    return rawFrame % totalFrames;
  }
  return Math.min(rawFrame, totalFrames - 1);
}

function makeEven(n: number): number {
  const rounded = Math.max(2, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

/**
 * Computes preview canvas dimensions for the selected quality preset while
 * preserving aspect ratio and never upscaling beyond the JSON story dimensions.
 */
export function computePreviewDimensions(
  storyWidth: number,
  storyHeight: number,
  quality: PreviewQuality,
): [number, number] {
  const option = PREVIEW_QUALITY_OPTIONS.find((item) => item.id === quality);
  if (!option || option.targetWidth === null || storyWidth <= option.targetWidth) {
    return [storyWidth, storyHeight];
  }

  const width = option.targetWidth;
  const height = makeEven((width * storyHeight) / Math.max(1, storyWidth));
  return [width, height];
}

/**
 * Calculates a balanced H.264 target bitrate proportional to pixel count and frame rate.
 */
export function computeVideoBitrate(width: number, height: number, fps: number): number {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const safeFps = Math.max(1, fps);
  const bitsPerPixelPerFrame = 0.11;
  const estimate = Math.round(safeW * safeH * safeFps * bitsPerPixelPerFrame);
  return Math.max(1_000_000, Math.min(12_000_000, estimate));
}

export function computeRenderProgress(
  completedFrames: number,
  totalFrames: number,
  elapsedMs: number,
): RenderProgress {
  const safeTotal = Math.max(1, totalFrames);
  const safeDone = Math.max(0, Math.min(completedFrames, safeTotal));
  const percent = Math.round((safeDone / safeTotal) * 100);
  const safeElapsed = Math.max(0, elapsedMs);

  let etaSeconds: number | null = null;
  if (safeDone >= 1 && safeDone < safeTotal && safeElapsed > 0) {
    const msPerFrame = safeElapsed / safeDone;
    etaSeconds = ((safeTotal - safeDone) * msPerFrame) / 1000;
  } else if (safeDone === safeTotal) {
    etaSeconds = 0;
  }

  return {
    frame: safeDone,
    totalFrames: safeTotal,
    percent,
    elapsedMs: safeElapsed,
    etaSeconds,
  };
}

export function formatRemainingTime(etaSeconds: number | null): string {
  if (etaSeconds === null || !Number.isFinite(etaSeconds)) {
    return 'Menghitung...';
  }
  if (etaSeconds <= 0) {
    return 'Selesai';
  }
  if (etaSeconds < 1) {
    return '< 1 dtk';
  }
  const rounded = Math.ceil(etaSeconds);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  if (minutes > 0) {
    return `${minutes} mnt ${seconds} dtk`;
  }
  return `${seconds} dtk`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildOutputFileName(story: Story): string {
  const baseTitle = (story.judul || 'animasi-cerita')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const partSuffix =
    story.part !== undefined && story.part !== null && String(story.part).trim() !== ''
      ? `-part-${String(story.part).trim().replace(/[^a-zA-Z0-9]+/g, '')}`
      : '';

  return `${baseTitle || 'animasi-cerita'}${partSuffix}.mp4`;
}
