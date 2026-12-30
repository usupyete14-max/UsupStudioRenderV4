import {
  buildSkillSandboxSrcDoc,
  SkillSandboxClient,
} from './skillSandbox';
import type { BasicSkillStory } from './skillPackage';
import type { CapturedShotFrame } from './frameCapture';

/**
 * Computes the midpoint timestamp (seconds) for every shot in a basic skill story.
 */
export function computeSkillMiddleShotTimes(story: BasicSkillStory): number[] {
  const times: number[] = [];
  let acc = 0;
  for (const shot of story.shots) {
    const dur = Math.max(0.1, Number(shot.durasi) || 0.1);
    times.push(acc + dur * 0.5);
    acc += dur;
  }
  return times;
}

function bitmapToScaledJpegBase64(
  bitmap: ImageBitmap,
  maxWidth = 360,
  quality = 0.72,
): string {
  const srcW = bitmap.width || 1;
  const srcH = bitmap.height || 1;
  const scale = Math.min(1, maxWidth / srcW);
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D tidak tersedia untuk mengonversi frame sandbox.');
  }
  ctx.drawImage(bitmap, 0, 0, dstW, dstH);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
}

/**
 * Captures 1 middle-duration frame per shot by executing engine.js inside a fresh,
 * strictly isolated <iframe sandbox="allow-scripts"> (NO allow-same-origin, NO network via CSP).
 */
export async function captureSkillShotFramesInSandbox(options: {
  engineJs: string;
  story: BasicSkillStory;
  width?: number;
  height?: number;
  maxWidth?: number;
  quality?: number;
  maxShots?: number;
  signal?: AbortSignal;
}): Promise<CapturedShotFrame[]> {
  const {
    engineJs,
    story,
    width = 360,
    height = 640,
    maxWidth = 360,
    quality = 0.72,
    maxShots = 12,
    signal,
  } = options;

  if (typeof document === 'undefined') {
    throw new Error('Browser DOM tidak tersedia untuk sandbox iframe.');
  }
  if (signal?.aborted) {
    throw new DOMException('Proses dibatalkan.', 'AbortError');
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('title', 'Sandbox QA Skill');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '-9999px';
  iframe.style.width = '1px';
  iframe.style.height = '1px';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  const client = new SkillSandboxClient(iframe);
  const frames: CapturedShotFrame[] = [];
  const rawFps = Number(story.fps);
  const fps = Number.isFinite(rawFps) && rawFps >= 1 && rawFps <= 120 ? rawFps : 24;

  try {
    iframe.srcdoc = buildSkillSandboxSrcDoc(engineJs);
    document.body.appendChild(iframe);

    await client.init(story, width, height);

    const midTimes = computeSkillMiddleShotTimes(story).slice(0, maxShots);
    for (let i = 0; i < midTimes.length; i++) {
      if (signal?.aborted) {
        throw new DOMException('Proses dibatalkan.', 'AbortError');
      }
      const t = midTimes[i];
      const bitmap = await client.renderAt(t);
      try {
        const data = bitmapToScaledJpegBase64(bitmap, maxWidth, quality);
        frames.push({
          shotIndex: i,
          frameIndex: Math.round(t * fps),
          mimeType: 'image/jpeg',
          data,
        });
      } finally {
        bitmap.close();
      }
    }
    return frames;
  } finally {
    client.dispose();
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
