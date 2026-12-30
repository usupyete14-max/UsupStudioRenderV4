import type { EngineWindow, Story } from '../types/story';
import { computeStoryTimeline } from './engineHelpers';

export interface CapturedShotFrame {
  shotIndex: number;
  frameIndex: number;
  mimeType: 'image/jpeg';
  data: string;
}

/**
 * Computes the exact middle frame index for every shot in a story.
 */
export function computeMiddleShotFrames(story: Story): number[] {
  const timeline = computeStoryTimeline(story);
  const lastValidFrame = Math.max(0, timeline.totalFrames - 1);

  return story.shots.map((shot, idx) => {
    const startSec = timeline.starts[idx] ?? 0;
    const midSec = startSec + Math.max(0, Number(shot.durasi) || 0) * 0.5;
    const rawFrame = Math.round(midSec * timeline.fps);
    return Math.max(0, Math.min(rawFrame, lastValidFrame));
  });
}

function encodeScaledJpegBase64(
  sourceCanvas: HTMLCanvasElement,
  maxWidth = 360,
  quality = 0.72,
): string {
  const srcW = sourceCanvas.width || 1;
  const srcH = sourceCanvas.height || 1;
  const scale = Math.min(1, maxWidth / srcW);
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = dstW;
  tempCanvas.height = dstH;
  const ctx = tempCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D tidak tersedia untuk mengambil gambar adegan.');
  }
  ctx.drawImage(sourceCanvas, 0, 0, dstW, dstH);

  const dataUrl = tempCanvas.toDataURL('image/jpeg', quality);
  return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
}

/**
 * Renders the middle frame of each shot using the live WebGL2 engine and
 * returns lightweight base64 JPEG captures. Restores previous story/frame afterward.
 */
export function captureShotMiddleFrames(options: {
  engine: EngineWindow;
  canvas: HTMLCanvasElement;
  story: Story;
  restoreStory?: Story;
  restoreFrame?: number;
  maxWidth?: number;
  quality?: number;
  maxShots?: number;
}): CapturedShotFrame[] {
  const {
    engine,
    canvas,
    story,
    restoreStory,
    restoreFrame,
    maxWidth = 360,
    quality = 0.72,
    maxShots = 12,
  } = options;

  if (typeof engine.setStory !== 'function' || typeof engine.renderFrame !== 'function') {
    throw new Error('Mesin WebGL2 belum siap untuk menangkap gambar adegan.');
  }

  const middleFrames = computeMiddleShotFrames(story).slice(0, maxShots);
  const captures: CapturedShotFrame[] = [];

  try {
    engine.setStory(story);
    for (let i = 0; i < middleFrames.length; i++) {
      const frameIndex = middleFrames[i];
      engine.renderFrame(frameIndex);
      const data = encodeScaledJpegBase64(canvas, maxWidth, quality);
      captures.push({
        shotIndex: i,
        frameIndex,
        mimeType: 'image/jpeg',
        data,
      });
    }
  } finally {
    if (restoreStory) {
      try {
        engine.setStory(restoreStory);
        if (typeof restoreFrame === 'number') {
          engine.renderFrame(restoreFrame);
        }
      } catch {
        // Ignore restore errors during teardown
      }
    }
  }

  return captures;
}
