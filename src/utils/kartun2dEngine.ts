import type {
  Kartun2DActorPlacement,
  Kartun2DBackgroundId,
  Kartun2DCameraId,
  Kartun2DCharacter,
  Kartun2DMoodId,
  Kartun2DParticleConfig,
  Kartun2DPropPlacement,
  Kartun2DShot,
  Kartun2DStory,
} from '../types/kartun2d';
import type { CapturedShotFrame } from './frameCapture';
import { computeKartun2DTimeline } from './kartun2dValidator';

interface MoodPalette {
  skyTop: string;
  skyBottom: string;
  horizon: string;
  farHill: string;
  midHill: string;
  ground: string;
  groundEdge: string;
  sunOrMoon: string;
  sunGlow: string;
  cloud: string;
  wall: string;
  wallShade: string;
  floor: string;
  floorShade: string;
  windowSky: string;
  isNight: boolean;
  tint: string;
  tintAlpha: number;
}

const MOOD_PALETTES: Record<Kartun2DMoodId, MoodPalette> = {
  pagi: {
    skyTop: '#6ea8d8',
    skyBottom: '#f7d9b5',
    horizon: '#fcebd2',
    farHill: '#8ab0a8',
    midHill: '#6c9c7d',
    ground: '#84b36d',
    groundEdge: '#5e8b4d',
    sunOrMoon: '#fff0b3',
    sunGlow: 'rgba(255, 224, 140, 0.45)',
    cloud: 'rgba(255, 252, 245, 0.88)',
    wall: '#efe3cf',
    wallShade: '#dccab1',
    floor: '#b58d64',
    floorShade: '#96714d',
    windowSky: '#b7dff5',
    isNight: false,
    tint: '#ffdfb0',
    tintAlpha: 0.06,
  },
  siang: {
    skyTop: '#4f9cd9',
    skyBottom: '#bde3fa',
    horizon: '#e6f6ff',
    farHill: '#7db59d',
    midHill: '#5c9d73',
    ground: '#7cb559',
    groundEdge: '#55873a',
    sunOrMoon: '#fff2a6',
    sunGlow: 'rgba(255, 238, 150, 0.42)',
    cloud: 'rgba(255, 255, 255, 0.92)',
    wall: '#f2ece1',
    wallShade: '#ddd4c5',
    floor: '#bd976f',
    floorShade: '#997550',
    windowSky: '#8ed0f7',
    isNight: false,
    tint: '#fff6d6',
    tintAlpha: 0.03,
  },
  senja: {
    skyTop: '#354b7d',
    skyBottom: '#f0975e',
    horizon: '#f9ca84',
    farHill: '#7e6d88',
    midHill: '#596b67',
    ground: '#6f8e56',
    groundEdge: '#4f693c',
    sunOrMoon: '#ffd27a',
    sunGlow: 'rgba(255, 184, 98, 0.52)',
    cloud: 'rgba(255, 219, 186, 0.78)',
    wall: '#ead6c2',
    wallShade: '#cfb39b',
    floor: '#9f7553',
    floorShade: '#7d593c',
    windowSky: '#f4a269',
    isNight: false,
    tint: '#ff9e5e',
    tintAlpha: 0.08,
  },
  malam: {
    skyTop: '#16203b',
    skyBottom: '#33466f',
    horizon: '#4e6087',
    farHill: '#283857',
    midHill: '#223544',
    ground: '#2b473e',
    groundEdge: '#1e332c',
    sunOrMoon: '#f9f1cc',
    sunGlow: 'rgba(249, 241, 204, 0.3)',
    cloud: 'rgba(130, 148, 186, 0.28)',
    wall: '#3c455c',
    wallShade: '#2d3448',
    floor: '#4c3f3d',
    floorShade: '#382e2c',
    windowSky: '#233257',
    isNight: true,
    tint: '#2b4178',
    tintAlpha: 0.14,
  },
  hujan: {
    skyTop: '#3c4d63',
    skyBottom: '#7e91a6',
    horizon: '#9fb0bf',
    farHill: '#586d7a',
    midHill: '#465e5d',
    ground: '#4d6b57',
    groundEdge: '#385040',
    sunOrMoon: '#dce6ee',
    sunGlow: 'rgba(210, 224, 236, 0.16)',
    cloud: 'rgba(104, 118, 136, 0.68)',
    wall: '#c7cfd6',
    wallShade: '#aeb7c0',
    floor: '#706b68',
    floorShade: '#575350',
    windowSky: '#7c90a3',
    isNight: false,
    tint: '#557294',
    tintAlpha: 0.12,
  },
  hangat: {
    skyTop: '#6b4f6e',
    skyBottom: '#f2b880',
    horizon: '#fce0ae',
    farHill: '#8d6c7f',
    midHill: '#6c7c66',
    ground: '#849a5d',
    groundEdge: '#5c6e3e',
    sunOrMoon: '#ffe399',
    sunGlow: 'rgba(255, 209, 128, 0.5)',
    cloud: 'rgba(255, 234, 204, 0.8)',
    wall: '#f1dfca',
    wallShade: '#d8c0a6',
    floor: '#a87c54',
    floorShade: '#835d3b',
    windowSky: '#f4c082',
    isNight: false,
    tint: '#ffb86b',
    tintAlpha: 0.08,
  },
};

export function deterministicHash(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = clamp(Math.round(parseInt(full.slice(0, 2), 16) * factor), 0, 255);
  const g = clamp(Math.round(parseInt(full.slice(2, 4), 16) * factor), 0, 255);
  const b = clamp(Math.round(parseInt(full.slice(4, 6), 16) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface CameraTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export function computeKartun2DCamera(
  camera: Kartun2DCameraId,
  progress: number,
  width: number,
  height: number,
): CameraTransform {
  const e = easeInOutCubic(progress);
  switch (camera) {
    case 'sedang':
      return { scale: 1.12, offsetX: 0, offsetY: -height * 0.03 };
    case 'dekat':
      return { scale: 1.32, offsetX: 0, offsetY: -height * 0.08 };
    case 'zoom_masuk':
      return { scale: 1.0 + 0.18 * e, offsetX: 0, offsetY: -height * 0.04 * e };
    case 'zoom_keluar':
      return { scale: 1.18 - 0.18 * e, offsetX: 0, offsetY: -height * 0.04 * (1 - e) };
    case 'geser_kiri':
      return { scale: 1.1, offsetX: width * (0.045 - 0.09 * e), offsetY: -height * 0.015 };
    case 'geser_kanan':
      return { scale: 1.1, offsetX: width * (-0.045 + 0.09 * e), offsetY: -height * 0.015 };
    case 'pan_atas':
      return { scale: 1.12, offsetX: 0, offsetY: height * (0.04 - 0.09 * e) };
    case 'lebar':
    default:
      return { scale: 1.0 + 0.03 * e, offsetX: 0, offsetY: 0 };
  }
}

export interface ActiveShotSlice {
  shot: Kartun2DShot;
  index: number;
  localSec: number;
  durationSec: number;
  progress: number;
}

export function findShotAtTime(story: Kartun2DStory, tSec: number): ActiveShotSlice {
  const shots = story.shots;
  let acc = 0;
  for (let i = 0; i < shots.length; i++) {
    const dur = Math.max(0.1, Number(shots[i].durasi) || 3);
    if (tSec < acc + dur || i === shots.length - 1) {
      const localSec = Math.max(0, tSec - acc);
      return {
        shot: shots[i],
        index: i,
        localSec,
        durationSec: dur,
        progress: clamp(localSec / dur, 0, 1),
      };
    }
    acc += dur;
  }
  return {
    shot: shots[0],
    index: 0,
    localSec: 0,
    durationSec: 3,
    progress: 0,
  };
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;

function getPaperGrainTile(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const tile = document.createElement('canvas');
  tile.width = 96;
  tile.height = 96;
  const gctx = tile.getContext('2d');
  if (!gctx) return null;
  const img = gctx.createImageData(96, 96);
  for (let i = 0; i < 96 * 96; i++) {
    const n = deterministicHash(i * 0.73 + 11.2);
    const val = Math.floor(200 + (n - 0.5) * 55);
    const p = i * 4;
    img.data[p] = val;
    img.data[p + 1] = Math.max(0, val - 6);
    img.data[p + 2] = Math.max(0, val - 14);
    img.data[p + 3] = 26;
  }
  gctx.putImageData(img, 0, 0);
  cachedGrainCanvas = tile;
  return tile;
}

// ---------- Background Renderer (12 layered parallax storybook scenes) ----------

function drawSkyBase(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pal: MoodPalette,
  skyTop: string,
  skyBottom: string,
  t: number,
  parallaxX: number,
): void {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.75);
  skyGrad.addColorStop(0, skyTop);
  skyGrad.addColorStop(0.72, skyBottom);
  skyGrad.addColorStop(1, pal.horizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-W * 0.25, -H * 0.25, W * 1.5, H * 1.5);

  // Stars at night
  if (pal.isNight) {
    for (let i = 0; i < 42; i++) {
      const sx = deterministicHash(i * 3.1 + 1.7) * W;
      const sy = deterministicHash(i * 5.7 + 2.3) * H * 0.45;
      const twinkle = 0.45 + 0.55 * Math.sin(t * 2.2 + i * 1.7);
      const r = 1.2 + deterministicHash(i * 9.3) * 2.2;
      ctx.fillStyle = `rgba(255, 248, 214, ${twinkle.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sun or moon
  const orbX = W * 0.74 - parallaxX * 0.12;
  const orbY = pal.isNight ? H * 0.17 : H * 0.22;
  const orbR = W * 0.085;
  const glow = ctx.createRadialGradient(orbX, orbY, orbR * 0.3, orbX, orbY, orbR * 3.4);
  glow.addColorStop(0, pal.sunGlow);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR * 3.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.sunOrMoon;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fill();

  if (pal.isNight) {
    ctx.fillStyle = skyTop;
    ctx.beginPath();
    ctx.arc(orbX + orbR * 0.38, orbY - orbR * 0.2, orbR * 0.86, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting flat clouds
  ctx.fillStyle = pal.cloud;
  for (let i = 0; i < 4; i++) {
    const base = deterministicHash(i * 7.3 + 5.1) * W * 1.2;
    const cx = ((base + t * (7 + i * 2) - parallaxX * 0.18) % (W * 1.4)) - W * 0.2;
    const cy = H * (0.12 + (i % 3) * 0.085);
    const sc = 0.75 + deterministicHash(i * 4.4) * 0.55;
    ctx.beginPath();
    ctx.arc(cx, cy, 28 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 28 * sc, cy - 12 * sc, 32 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 62 * sc, cy - 4 * sc, 26 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 82 * sc, cy + 6 * sc, 20 * sc, 0, Math.PI * 2);
    ctx.arc(cx - 18 * sc, cy + 6 * sc, 18 * sc, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHillsAndGround(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pal: MoodPalette,
  groundColor: string,
  ink: string,
  parallaxX: number,
  groundY: number,
): void {
  // Far hills
  ctx.fillStyle = pal.farHill;
  ctx.beginPath();
  ctx.moveTo(-W * 0.3, H);
  ctx.quadraticCurveTo(W * 0.12 - parallaxX * 0.2, H * 0.51, W * 0.48 - parallaxX * 0.2, H * 0.61);
  ctx.quadraticCurveTo(W * 0.85 - parallaxX * 0.2, H * 0.5, W * 1.3, H * 0.62);
  ctx.lineTo(W * 1.3, H * 1.2);
  ctx.lineTo(-W * 0.3, H * 1.2);
  ctx.closePath();
  ctx.fill();

  // Mid hills
  ctx.fillStyle = pal.midHill;
  ctx.beginPath();
  ctx.moveTo(-W * 0.3, H);
  ctx.quadraticCurveTo(W * 0.28 - parallaxX * 0.35, H * 0.57, W * 0.64 - parallaxX * 0.35, H * 0.65);
  ctx.quadraticCurveTo(W * 0.96 - parallaxX * 0.35, H * 0.58, W * 1.3, H * 0.66);
  ctx.lineTo(W * 1.3, H * 1.2);
  ctx.lineTo(-W * 0.3, H * 1.2);
  ctx.closePath();
  ctx.fill();

  // Main ground plane
  ctx.fillStyle = groundColor;
  ctx.fillRect(-W * 0.3, groundY, W * 1.6, H * 0.6);

  // Subtle horizon rim line
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-W * 0.3, groundY);
  ctx.lineTo(W * 1.3, groundY);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Darker foreground band
  ctx.fillStyle = pal.groundEdge;
  ctx.fillRect(-W * 0.3, H * 0.86, W * 1.6, H * 0.4);
}

function drawInteriorBase(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pal: MoodPalette,
  ink: string,
  kind: 'rumah' | 'kamar' | 'dapur' | 'sekolah',
): void {
  const floorY = H * 0.68;
  // Wall
  ctx.fillStyle = pal.wall;
  ctx.fillRect(-W * 0.25, -H * 0.2, W * 1.5, floorY + H * 0.2);

  // Subtle wallpaper / wainscoting stripe
  ctx.fillStyle = pal.wallShade;
  ctx.fillRect(-W * 0.25, floorY - H * 0.14, W * 1.5, H * 0.14);

  // Baseboard trim
  ctx.fillStyle = shadeHex(pal.floor, 0.78);
  ctx.fillRect(-W * 0.25, floorY - 12, W * 1.5, 14);

  // Floor
  ctx.fillStyle = pal.floor;
  ctx.fillRect(-W * 0.25, floorY, W * 1.5, H * 0.6);

  // Floor planks
  ctx.strokeStyle = pal.floorShade;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const py = floorY + (i + 1) * (H * 0.055);
    ctx.beginPath();
    ctx.moveTo(-W * 0.25, py);
    ctx.lineTo(W * 1.25, py);
    ctx.stroke();
  }

  // Room-specific backdrop details
  if (kind === 'sekolah') {
    // Big chalkboard
    const bx = W * 0.14;
    const by = H * 0.24;
    const bw = W * 0.72;
    const bh = H * 0.25;
    drawRoundRect(ctx, bx - 10, by - 10, bw + 20, bh + 20, 12);
    ctx.fillStyle = '#8b5e3c';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    drawRoundRect(ctx, bx, by, bw, bh, 6);
    ctx.fillStyle = '#2d5a47';
    ctx.fill();
    // Subtle chalk scribbles
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx + 36, by + 56);
    ctx.lineTo(bx + bw * 0.45, by + 56);
    ctx.moveTo(bx + 36, by + 92);
    ctx.lineTo(bx + bw * 0.72, by + 92);
    ctx.moveTo(bx + 36, by + 128);
    ctx.lineTo(bx + bw * 0.56, by + 128);
    ctx.stroke();
  } else if (kind === 'kamar') {
    // Framed poster + cozy bed silhouette on left
    drawRoundRect(ctx, W * 0.12, H * 0.22, W * 0.26, H * 0.18, 8);
    ctx.fillStyle = '#f2c179';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#d46a4c';
    ctx.beginPath();
    ctx.arc(W * 0.25, H * 0.3, W * 0.055, 0, Math.PI * 2);
    ctx.fill();

    // Window showing sky mood
    const wx = W * 0.56;
    const wy = H * 0.2;
    drawRoundRect(ctx, wx, wy, W * 0.3, H * 0.25, 10);
    ctx.fillStyle = pal.windowSky;
    ctx.fill();
    ctx.strokeStyle = '#f8f2e6';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx + W * 0.15, wy);
    ctx.lineTo(wx + W * 0.15, wy + H * 0.25);
    ctx.moveTo(wx, wy + H * 0.125);
    ctx.lineTo(wx + W * 0.3, wy + H * 0.125);
    ctx.stroke();
  } else if (kind === 'dapur') {
    // Cabinets and tiled backsplash
    const tileY = H * 0.42;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, tileY, W, H * 0.15);
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.15;
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= W; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, tileY);
      ctx.lineTo(x, tileY + H * 0.15);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Upper cabinets
    drawRoundRect(ctx, W * 0.08, H * 0.22, W * 0.84, H * 0.14, 10);
    ctx.fillStyle = '#c9a682';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W * 0.36, H * 0.22);
    ctx.lineTo(W * 0.36, H * 0.36);
    ctx.moveTo(W * 0.64, H * 0.22);
    ctx.lineTo(W * 0.64, H * 0.36);
    ctx.stroke();

    // Lower counter
    ctx.fillStyle = '#b48b64';
    ctx.fillRect(0, H * 0.56, W, H * 0.14);
    ctx.strokeRect(-4, H * 0.56, W + 8, H * 0.14);
  } else {
    // Cozy living room window + curtain
    const wx = W * 0.32;
    const wy = H * 0.2;
    drawRoundRect(ctx, wx, wy, W * 0.36, H * 0.26, 12);
    ctx.fillStyle = pal.windowSky;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    // Window crossbars
    ctx.strokeStyle = '#fbf6ed';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(wx + W * 0.18, wy + 2);
    ctx.lineTo(wx + W * 0.18, wy + H * 0.26 - 2);
    ctx.moveTo(wx + 2, wy + H * 0.13);
    ctx.lineTo(wx + W * 0.36 - 2, wy + H * 0.13);
    ctx.stroke();
    // Soft curtains
    ctx.fillStyle = '#d47c5d';
    drawRoundRect(ctx, wx - 28, wy - 10, 42, H * 0.31, 14);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawRoundRect(ctx, wx + W * 0.36 - 14, wy - 10, 42, H * 0.31, 14);
    ctx.fill();
    ctx.stroke();
  }
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  latar: Kartun2DBackgroundId,
  pal: MoodPalette,
  skyTop: string,
  skyBottom: string,
  groundColor: string,
  ink: string,
  t: number,
  parallaxX: number,
): void {
  if (latar === 'rumah' || latar === 'kamar' || latar === 'dapur' || latar === 'sekolah') {
    drawInteriorBase(ctx, W, H, pal, ink, latar);
    return;
  }

  drawSkyBase(ctx, W, H, pal, skyTop, skyBottom, t, parallaxX);

  const groundY = H * 0.68;

  if (latar === 'langit') {
    // Dreamy floating cloud banks only
    ctx.fillStyle = pal.cloud;
    ctx.beginPath();
    ctx.arc(W * 0.18, H * 0.78, W * 0.28, 0, Math.PI * 2);
    ctx.arc(W * 0.52, H * 0.74, W * 0.34, 0, Math.PI * 2);
    ctx.arc(W * 0.88, H * 0.8, W * 0.3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (latar === 'pantai') {
    // Ocean bands
    const seaY = H * 0.58;
    ctx.fillStyle = pal.isNight ? '#1f4166' : '#2e88b5';
    ctx.fillRect(-W * 0.25, seaY, W * 1.5, H * 0.16);
    // Animated sea shimmer
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const wy = seaY + 18 + i * 24;
      const wx = W * 0.1 + ((i * 130 + Math.sin(t * 1.5 + i) * 18) % (W * 0.8));
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + 66, wy);
      ctx.stroke();
    }
    // Warm sand curve
    ctx.fillStyle = pal.isNight ? '#7a6c5a' : '#ecd09b';
    ctx.beginPath();
    ctx.moveTo(-W * 0.25, H * 0.69);
    ctx.quadraticCurveTo(W * 0.5, H * 0.64, W * 1.25, H * 0.7);
    ctx.lineTo(W * 1.25, H * 1.2);
    ctx.lineTo(-W * 0.25, H * 1.2);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (latar === 'kota') {
    // Layered flat city silhouettes
    const bCount = 9;
    const bw = (W * 1.2) / bCount;
    for (let i = 0; i < bCount; i++) {
      const bx = -W * 0.1 + i * bw - parallaxX * 0.25;
      const bh = H * (0.18 + deterministicHash(i * 4.7 + 1.1) * 0.26);
      const by = groundY - bh;
      ctx.fillStyle = i % 2 === 0 ? pal.farHill : shadeHex(pal.farHill, 0.84);
      ctx.fillRect(bx + 2, by, bw - 4, bh + 4);
      // Warm glowing windows
      ctx.fillStyle = pal.isNight ? 'rgba(255, 224, 128, 0.78)' : 'rgba(255, 248, 228, 0.55)';
      const cols = 3;
      const rows = Math.max(2, Math.floor(bh / 42));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (deterministicHash(i * 19 + r * 7 + c * 3) > 0.38) {
            ctx.fillRect(bx + 12 + c * 22, by + 16 + r * 32, 12, 16);
          }
        }
      }
    }
    drawHillsAndGround(ctx, W, H, pal, shadeHex(groundColor, 0.72), ink, parallaxX, groundY);
    // Sidewalk strip
    ctx.fillStyle = pal.isNight ? '#444b57' : '#c9c1b4';
    ctx.fillRect(-W * 0.25, groundY, W * 1.5, 42);
    return;
  }

  if (latar === 'hutan') {
    drawHillsAndGround(ctx, W, H, pal, shadeHex(groundColor, 0.82), ink, parallaxX, groundY);
    // Dense storybook pine & round silhouettes behind actors
    for (let i = 0; i < 8; i++) {
      const tx = W * (i / 7) - parallaxX * 0.4;
      const th = 200 + deterministicHash(i * 6.1) * 140;
      const trunkColor = pal.isNight ? '#312622' : '#614231';
      ctx.fillStyle = trunkColor;
      ctx.fillRect(tx - 11, groundY - th * 0.5, 22, th * 0.5 + 8);
      ctx.fillStyle = i % 2 === 0 ? shadeHex(pal.midHill, 0.85) : shadeHex(pal.farHill, 0.75);
      ctx.beginPath();
      ctx.arc(tx, groundY - th * 0.62, 54 + (i % 3) * 12, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (latar === 'pasar') {
    drawHillsAndGround(ctx, W, H, pal, pal.isNight ? '#5c4b41' : '#c8a982', ink, parallaxX, groundY);
    // Festive market awning silhouettes
    const colors = ['#d95f49', '#e5a93c', '#2e8a84'];
    for (let i = 0; i < 3; i++) {
      const sx = W * (0.04 + i * 0.32) - parallaxX * 0.3;
      const sy = groundY - 170;
      ctx.fillStyle = shadeHex('#6c4932', 0.9);
      ctx.fillRect(sx + 10, sy + 20, 12, 155);
      ctx.fillRect(sx + 166, sy + 20, 12, 155);
      drawRoundRect(ctx, sx, sy, 188, 42, 12);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.stroke();
      // Stripes
      ctx.fillStyle = 'rgba(255,250,235,0.62)';
      for (let st = 0; st < 4; st++) {
        ctx.fillRect(sx + 20 + st * 44, sy + 3, 18, 36);
      }
    }
    return;
  }

  // Default: taman / desa / malam
  drawHillsAndGround(ctx, W, H, pal, groundColor, ink, parallaxX, groundY);

  // Soft storybook pathway curve
  ctx.fillStyle = pal.isNight ? '#444b48' : '#e0c699';
  ctx.beginPath();
  ctx.moveTo(W * 0.36, groundY);
  ctx.quadraticCurveTo(W * 0.44, H * 0.78, W * 0.16, H * 1.1);
  ctx.lineTo(W * 0.88, H * 1.1);
  ctx.quadraticCurveTo(W * 0.56, H * 0.78, W * 0.62, groundY);
  ctx.closePath();
  ctx.fill();

  if (latar === 'desa') {
    // Distant village silhouettes
    for (let i = 0; i < 3; i++) {
      const hx = W * (0.14 + i * 0.34) - parallaxX * 0.25;
      const hy = groundY - 58;
      ctx.fillStyle = shadeHex(pal.midHill, 0.78);
      ctx.fillRect(hx, hy, 76, 58);
      ctx.beginPath();
      ctx.moveTo(hx - 12, hy + 4);
      ctx.lineTo(hx + 38, hy - 34);
      ctx.lineTo(hx + 88, hy + 4);
      ctx.closePath();
      ctx.fillStyle = '#9c5241';
      ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(hx + 28, hy + 18, 20, 22);
    }
  }
}

// ---------- Props Library (16 flat cartoon props) ----------

function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: Kartun2DPropPlacement,
  W: number,
  H: number,
  ink: string,
  pal: MoodPalette,
  t: number,
): void {
  const x = prop.x * W;
  const y = (prop.y ?? 0.72) * H;
  const s = (prop.skala ?? 1) * (W / 720);
  const dir = prop.arah === -1 ? -1 : 1;
  const accent = prop.warna || '#e08e45';

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * dir, s);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft ground contact shadow
  ctx.fillStyle = 'rgba(20, 16, 12, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 48, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (prop.jenis) {
    case 'pohon': {
      ctx.fillStyle = '#7c5338';
      drawRoundRect(ctx, -16, -155, 32, 162, 10);
      ctx.fill();
      ctx.stroke();

      const sway = Math.sin(t * 1.4 + prop.x * 10) * 4;
      ctx.fillStyle = prop.warna || (pal.isNight ? '#2e6656' : '#4a9858');
      ctx.beginPath();
      ctx.arc(sway, -210, 74, 0, Math.PI * 2);
      ctx.arc(-44 + sway, -165, 52, 0, Math.PI * 2);
      ctx.arc(46 + sway, -162, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(-18 + sway, -228, 30, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bangku': {
      ctx.fillStyle = '#8b5e3c';
      drawRoundRect(ctx, -78, -66, 156, 30, 8);
      ctx.fill();
      ctx.stroke();
      drawRoundRect(ctx, -84, -32, 168, 18, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#47434a';
      ctx.fillRect(-66, -18, 12, 24);
      ctx.fillRect(54, -18, 12, 24);
      break;
    }
    case 'lampu_taman': {
      ctx.fillStyle = '#3b424d';
      ctx.fillRect(-7, -230, 14, 236);
      ctx.strokeRect(-7, -230, 14, 236);
      drawRoundRect(ctx, -20, -14, 40, 20, 6);
      ctx.fill();
      ctx.stroke();
      // Warm glowing lantern head
      const glow = ctx.createRadialGradient(0, -245, 6, 0, -245, 95);
      glow.addColorStop(0, 'rgba(255, 226, 128, 0.72)');
      glow.addColorStop(1, 'rgba(255, 226, 128, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -245, 95, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = prop.warna || '#ffe07a';
      drawRoundRect(ctx, -24, -270, 48, 44, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3b424d';
      ctx.beginPath();
      ctx.moveTo(-32, -268);
      ctx.lineTo(0, -292);
      ctx.lineTo(32, -268);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'lentera': {
      const pulse = 0.85 + 0.15 * Math.sin(t * 4.2);
      const glow = ctx.createRadialGradient(0, -28, 8, 0, -28, 110 * pulse);
      glow.addColorStop(0, 'rgba(255, 214, 92, 0.72)');
      glow.addColorStop(1, 'rgba(255, 214, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -28, 110 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      drawRoundRect(ctx, -22, -54, 44, 52, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath();
      ctx.ellipse(0, -28, 10, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b332f';
      drawRoundRect(ctx, -26, -64, 52, 12, 5);
      ctx.fill();
      ctx.stroke();
      drawRoundRect(ctx, -26, -6, 52, 10, 4);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'rumah_kecil': {
      ctx.fillStyle = prop.warna || '#efe0c8';
      drawRoundRect(ctx, -78, -124, 156, 128, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b95140';
      ctx.beginPath();
      ctx.moveTo(-98, -118);
      ctx.lineTo(0, -196);
      ctx.lineTo(98, -118);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7e5336';
      drawRoundRect(ctx, -22, -74, 44, 78, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd980';
      drawRoundRect(ctx, 32, -88, 30, 32, 6);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'meja': {
      ctx.fillStyle = '#9c6e46';
      drawRoundRect(ctx, -76, -86, 152, 22, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-62, -66, 14, 72);
      ctx.strokeRect(-62, -66, 14, 72);
      ctx.fillRect(48, -66, 14, 72);
      ctx.strokeRect(48, -66, 14, 72);
      break;
    }
    case 'kursi': {
      ctx.fillStyle = '#8b5e3c';
      drawRoundRect(ctx, -32, -96, 12, 96, 4);
      ctx.fill();
      ctx.stroke();
      drawRoundRect(ctx, -34, -48, 64, 16, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(18, -32, 10, 36);
      ctx.strokeRect(18, -32, 10, 36);
      break;
    }
    case 'buku': {
      ctx.fillStyle = prop.warna || '#407899';
      drawRoundRect(ctx, -28, -28, 56, 32, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff9ec';
      ctx.fillRect(-20, -22, 40, 8);
      break;
    }
    case 'bunga': {
      for (let i = -1; i <= 1; i++) {
        const bx = i * 24;
        const bh = 38 + Math.abs(i) * -6;
        ctx.strokeStyle = '#3d7a47';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(bx, 4);
        ctx.lineTo(bx + i * 4, -bh);
        ctx.stroke();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.fillStyle = prop.warna || (i === 0 ? '#f4a261' : '#f28482');
        ctx.beginPath();
        ctx.arc(bx + i * 4, -bh - 8, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe588';
        ctx.beginPath();
        ctx.arc(bx + i * 4, -bh - 8, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'sepeda': {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(-44, -26, 26, 0, Math.PI * 2);
      ctx.arc(44, -26, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = prop.warna || '#d95f49';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-44, -26);
      ctx.lineTo(-4, -58);
      ctx.lineTo(28, -58);
      ctx.lineTo(44, -26);
      ctx.moveTo(-4, -58);
      ctx.lineTo(-8, -26);
      ctx.lineTo(28, -58);
      ctx.stroke();
      break;
    }
    case 'tenda': {
      ctx.fillStyle = prop.warna || '#d97254';
      ctx.beginPath();
      ctx.moveTo(-88, 4);
      ctx.lineTo(0, -118);
      ctx.lineTo(88, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2d3142';
      ctx.beginPath();
      ctx.moveTo(-24, 4);
      ctx.lineTo(0, -54);
      ctx.lineTo(24, 4);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'perahu': {
      ctx.fillStyle = prop.warna || '#8b5a3c';
      ctx.beginPath();
      ctx.moveTo(-78, -26);
      ctx.lineTo(78, -26);
      ctx.lineTo(54, 6);
      ctx.lineTo(-54, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'papan_tulis': {
      ctx.fillStyle = '#8b5e3c';
      drawRoundRect(ctx, -64, -128, 128, 92, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2d5a47';
      ctx.fillRect(-54, -118, 108, 72);
      ctx.fillStyle = '#8b5e3c';
      ctx.fillRect(-44, -36, 10, 42);
      ctx.fillRect(34, -36, 10, 42);
      break;
    }
    case 'rak_buku': {
      ctx.fillStyle = '#8b5e3c';
      drawRoundRect(ctx, -56, -160, 112, 164, 8);
      ctx.fill();
      ctx.stroke();
      const bColors = ['#d9694c', '#2a908c', '#e6b84d', '#5c7ca8'];
      for (let row = 0; row < 3; row++) {
        const ry = -118 + row * 48;
        ctx.fillStyle = '#5c3c24';
        ctx.fillRect(-48, ry, 96, 8);
        for (let b = 0; b < 4; b++) {
          ctx.fillStyle = bColors[(row + b) % bColors.length];
          ctx.fillRect(-42 + b * 22, ry - 32, 16, 32);
          ctx.strokeRect(-42 + b * 22, ry - 32, 16, 32);
        }
      }
      break;
    }
    case 'jendela': {
      drawRoundRect(ctx, -46, -140, 92, 100, 10);
      ctx.fillStyle = pal.windowSky;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -140);
      ctx.lineTo(0, -40);
      ctx.moveTo(-46, -90);
      ctx.lineTo(46, -90);
      ctx.stroke();
      break;
    }
    case 'kotak':
    default: {
      ctx.fillStyle = prop.warna || '#c68f56';
      drawRoundRect(ctx, -36, -64, 72, 68, 8);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-36, -34);
      ctx.lineTo(36, -34);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

// ---------- Modular Flat Cartoon Character Rig ----------

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  actor: Kartun2DActorPlacement,
  def: Kartun2DCharacter,
  W: number,
  H: number,
  ink: string,
  t: number,
  progress: number,
  localSec: number,
): { headTopX: number; headTopY: number } {
  const startX = actor.x;
  const endX = actor.keX !== undefined ? actor.keX : actor.x;
  const currXNorm = startX + (endX - startX) * easeInOutCubic(progress);
  const px = currXNorm * W;
  const py = (actor.y ?? 0.75) * H;
  const baseScale = (actor.skala ?? 1) * (def.tinggi ?? 1) * (W / 720);
  const dir = actor.arah === -1 ? -1 : 1;

  // Squash & stretch entrance pop
  const enter = clamp(localSec / 0.35, 0, 1);
  const pop = 0.88 + 0.12 * easeOutBack(enter);

  const action = actor.aksi ?? 'diam';
  const expr = actor.ekspresi ?? 'senang';
  const isWalking = action === 'jalan';
  const isRunning = action === 'lari';
  const isSitting = action === 'duduk';
  const isWaving = action === 'lambai';
  const isPointing = action === 'tunjuk';

  const walkCycle = isRunning ? t * 13 : isWalking ? t * 7.5 : 0;
  const breath = Math.sin(t * 2.8 + px * 0.01) * 3;
  const bob = isWalking || isRunning ? Math.abs(Math.sin(walkCycle)) * (isRunning ? -14 : -7) : breath;

  // Contact shadow
  ctx.fillStyle = 'rgba(20, 16, 12, 0.24)';
  ctx.beginPath();
  ctx.ellipse(px, py + 8 * baseScale, 42 * baseScale, 12 * baseScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(px, py + bob * baseScale);
  ctx.scale(baseScale * dir * pop, baseScale * (2 - pop) * 0.08 + baseScale * 0.92);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const legSwing = isWalking || isRunning ? Math.sin(walkCycle) * (isRunning ? 26 : 16) : 0;
  const armSwing = isWalking || isRunning ? -legSwing * 0.9 : 0;

  // Legs
  if (isSitting) {
    ctx.fillStyle = def.celana;
    drawRoundRect(ctx, -26, -72, 56, 26, 12);
    ctx.fill();
    ctx.stroke();
    drawRoundRect(ctx, 16, -64, 22, 60, 10);
    ctx.fill();
    ctx.stroke();
    // Shoes
    ctx.fillStyle = '#2d2624';
    drawRoundRect(ctx, 14, -10, 32, 16, 7);
    ctx.fill();
    ctx.stroke();
  } else if (def.modelBaju === 'gamis') {
    // Flowing skirt / gamis lower hem
    ctx.fillStyle = def.baju;
    ctx.beginPath();
    ctx.moveTo(-26, -156);
    ctx.lineTo(26, -156);
    ctx.lineTo(44, -12);
    ctx.lineTo(-44, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Subtle skirt fold highlight
    ctx.fillStyle = shadeHex(def.baju, 0.88);
    ctx.beginPath();
    ctx.moveTo(4, -150);
    ctx.lineTo(22, -150);
    ctx.lineTo(36, -15);
    ctx.lineTo(12, -15);
    ctx.closePath();
    ctx.fill();
    // Shoes peeking out
    ctx.fillStyle = '#2d2624';
    drawRoundRect(ctx, -26 + legSwing * 0.35, -14, 26, 14, 7);
    ctx.fill();
    ctx.stroke();
    drawRoundRect(ctx, 2 - legSwing * 0.35, -14, 26, 14, 7);
    ctx.fill();
    ctx.stroke();
  } else {
    // Back leg
    ctx.fillStyle = shadeHex(def.celana, 0.85);
    ctx.save();
    ctx.translate(-12, -88);
    ctx.rotate((-legSwing * Math.PI) / 180);
    drawRoundRect(ctx, -11, 0, 22, 78, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2d2624';
    drawRoundRect(ctx, -10, 68, 30, 16, 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Front leg
    ctx.fillStyle = def.celana;
    ctx.save();
    ctx.translate(12, -88);
    ctx.rotate((legSwing * Math.PI) / 180);
    drawRoundRect(ctx, -11, 0, 22, 78, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2d2624';
    drawRoundRect(ctx, -10, 68, 30, 16, 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Optional backpack behind body
  if (def.aksesori === 'tas') {
    ctx.fillStyle = def.warnaAksesori || '#c97a3d';
    drawRoundRect(ctx, -46, -158, 28, 62, 12);
    ctx.fill();
    ctx.stroke();
  }

  // Back arm
  ctx.save();
  ctx.translate(-22, -154);
  ctx.rotate(((-armSwing + 10) * Math.PI) / 180);
  ctx.fillStyle = shadeHex(def.baju, 0.9);
  drawRoundRect(ctx, -10, 0, 20, 62, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = def.kulit;
  ctx.beginPath();
  ctx.arc(0, 66, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Torso
  ctx.fillStyle = def.baju;
  drawRoundRect(ctx, -30, -170, 60, 88, 18);
  ctx.fill();
  ctx.stroke();

  // Outfit details
  if (def.modelBaju === 'jaket') {
    ctx.fillStyle = '#f5f0e6';
    ctx.fillRect(-8, -166, 16, 80);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-8, -166, 16, 80);
    ctx.lineWidth = 4.5;
  } else if (def.modelBaju === 'kemeja' || def.modelBaju === 'seragam') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-14, -170);
    ctx.lineTo(0, -148);
    ctx.lineTo(14, -170);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (def.modelBaju === 'seragam') {
      ctx.fillStyle = '#b9413b';
      ctx.beginPath();
      ctx.moveTo(-5, -148);
      ctx.lineTo(5, -148);
      ctx.lineTo(7, -112);
      ctx.lineTo(0, -104);
      ctx.lineTo(-7, -112);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Optional scarf or sling strap
  if (def.aksesori === 'syal') {
    ctx.fillStyle = def.warnaAksesori || '#e76f51';
    drawRoundRect(ctx, -28, -176, 56, 20, 10);
    ctx.fill();
    ctx.stroke();
    drawRoundRect(ctx, 8, -162, 16, 36, 7);
    ctx.fill();
    ctx.stroke();
  } else if (def.aksesori === 'selempang') {
    ctx.strokeStyle = def.warnaAksesori || '#f2c15a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-22, -168);
    ctx.lineTo(24, -92);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
  }

  // Neck
  ctx.fillStyle = def.kulit;
  drawRoundRect(ctx, -10, -186, 20, 22, 6);
  ctx.fill();
  ctx.stroke();

  // Back hair layer (for long hair / ponytail / hijab)
  if (def.modelRambut === 'panjang') {
    ctx.fillStyle = def.rambut;
    drawRoundRect(ctx, -44, -244, 88, 92, 34);
    ctx.fill();
    ctx.stroke();
  } else if (def.modelRambut === 'kuncir') {
    ctx.fillStyle = def.rambut;
    ctx.beginPath();
    ctx.ellipse(-48, -220, 18, 30, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (def.modelRambut === 'hijab') {
    ctx.fillStyle = def.warnaAksesori || shadeHex(def.baju, 1.08);
    ctx.beginPath();
    ctx.arc(0, -224, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawRoundRect(ctx, -44, -206, 88, 52, 24);
    ctx.fill();
    ctx.stroke();
  }

  // Head
  const headY = -224;
  ctx.fillStyle = def.kulit;
  ctx.beginPath();
  ctx.arc(0, headY, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ear (hidden under hijab)
  if (def.modelRambut !== 'hijab') {
    ctx.beginPath();
    ctx.arc(-38, headY + 4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Front hair / headgear
  if (def.modelRambut === 'pendek' || def.modelRambut === 'kuncir' || def.modelRambut === 'panjang') {
    ctx.fillStyle = def.rambut;
    ctx.beginPath();
    ctx.arc(0, headY - 8, 42, Math.PI * 1.02, Math.PI * 2.02);
    ctx.quadraticCurveTo(18, headY - 20, -14, headY - 28);
    ctx.quadraticCurveTo(-32, headY - 18, -41, headY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (def.modelRambut === 'peci') {
    ctx.fillStyle = '#201e24';
    drawRoundRect(ctx, -38, headY - 56, 76, 30, 8);
    ctx.fill();
    ctx.stroke();
  } else if (def.modelRambut === 'topi') {
    ctx.fillStyle = def.warnaAksesori || '#355c7d';
    ctx.beginPath();
    ctx.arc(0, headY - 16, 40, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawRoundRect(ctx, -4, headY - 20, 56, 12, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Soft rosy cheeks
  ctx.fillStyle = 'rgba(232, 118, 108, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-18, headY + 11, 8, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(22, headY + 11, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Blinking eyes
  const blinkPhase = (t + px * 0.013) % 3.6;
  const isBlinking = blinkPhase > 3.45;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 3.5;

  const eyeY = headY - 2;
  const eyeLeftX = -10;
  const eyeRightX = 18;
  if (isBlinking || expr === 'tawa') {
    ctx.beginPath();
    ctx.arc(eyeLeftX, eyeY + 2, 6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeRightX, eyeY + 2, 6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else if (expr === 'kaget') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(eyeLeftX, eyeY, 8, 0, Math.PI * 2);
    ctx.arc(eyeRightX, eyeY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(eyeLeftX + 1, eyeY, 3.5, 0, Math.PI * 2);
    ctx.arc(eyeRightX + 1, eyeY, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(eyeLeftX, eyeY, 4.8, 0, Math.PI * 2);
    ctx.arc(eyeRightX, eyeY, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(eyeLeftX - 1.5, eyeY - 1.8, 1.6, 0, Math.PI * 2);
    ctx.arc(eyeRightX - 1.5, eyeY - 1.8, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional glasses
  if (def.aksesori === 'kacamata') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(eyeLeftX - 11, eyeY - 9, 22, 18);
    ctx.strokeRect(eyeRightX - 11, eyeY - 9, 22, 18);
    ctx.beginPath();
    ctx.moveTo(eyeLeftX + 11, eyeY);
    ctx.lineTo(eyeRightX - 11, eyeY);
    ctx.stroke();
  }

  // Eyebrows
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  if (expr === 'marah') {
    ctx.moveTo(eyeLeftX - 8, eyeY - 14);
    ctx.lineTo(eyeLeftX + 6, eyeY - 9);
    ctx.moveTo(eyeRightX - 6, eyeY - 9);
    ctx.lineTo(eyeRightX + 8, eyeY - 14);
  } else if (expr === 'sedih') {
    ctx.moveTo(eyeLeftX - 8, eyeY - 9);
    ctx.lineTo(eyeLeftX + 6, eyeY - 14);
    ctx.moveTo(eyeRightX - 6, eyeY - 14);
    ctx.lineTo(eyeRightX + 8, eyeY - 9);
  } else if (expr === 'mikir') {
    ctx.moveTo(eyeLeftX - 7, eyeY - 12);
    ctx.lineTo(eyeLeftX + 6, eyeY - 12);
    ctx.moveTo(eyeRightX - 6, eyeY - 17);
    ctx.lineTo(eyeRightX + 7, eyeY - 13);
  } else if (expr === 'kaget') {
    ctx.moveTo(eyeLeftX - 7, eyeY - 17);
    ctx.lineTo(eyeLeftX + 7, eyeY - 18);
    ctx.moveTo(eyeRightX - 7, eyeY - 18);
    ctx.lineTo(eyeRightX + 7, eyeY - 17);
  } else {
    ctx.moveTo(eyeLeftX - 7, eyeY - 13);
    ctx.lineTo(eyeLeftX + 6, eyeY - 13);
    ctx.moveTo(eyeRightX - 6, eyeY - 13);
    ctx.lineTo(eyeRightX + 7, eyeY - 13);
  }
  ctx.stroke();

  // Mouth (animated lip-sync when speaking)
  const mouthX = 4;
  const mouthY = headY + 18;
  ctx.lineWidth = 3.5;
  if (actor.bicara) {
    const open = 4 + Math.abs(Math.sin(t * 14)) * 9;
    ctx.fillStyle = '#8b2f2f';
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY, 9, open, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'tawa') {
    ctx.fillStyle = '#8b2f2f';
    ctx.beginPath();
    ctx.arc(mouthX, mouthY - 2, 11, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'kaget') {
    ctx.fillStyle = '#8b2f2f';
    ctx.beginPath();
    ctx.arc(mouthX, mouthY + 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'sedih' || expr === 'marah') {
    ctx.beginPath();
    ctx.arc(mouthX, mouthY + 8, 9, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (expr === 'mikir') {
    ctx.beginPath();
    ctx.moveTo(mouthX - 7, mouthY + 2);
    ctx.lineTo(mouthX + 7, mouthY);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(mouthX, mouthY - 3, 10, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  // Front arm (with wave / point / swing)
  ctx.save();
  ctx.translate(22, -154);
  if (isWaving) {
    ctx.rotate(((-125 + Math.sin(t * 8) * 18) * Math.PI) / 180);
  } else if (isPointing) {
    ctx.rotate((-78 * Math.PI) / 180);
  } else {
    ctx.rotate(((armSwing - 8) * Math.PI) / 180);
  }
  ctx.fillStyle = def.baju;
  drawRoundRect(ctx, -10, 0, 20, 62, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = def.kulit;
  ctx.beginPath();
  ctx.arc(0, 66, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  return {
    headTopX: px,
    headTopY: py + (bob - 292) * baseScale,
  };
}

// ---------- Deterministic Weather & Ambient Particles ----------

function drawParticles(
  ctx: CanvasRenderingContext2D,
  cfg: Kartun2DParticleConfig | undefined,
  W: number,
  H: number,
  t: number,
): void {
  if (!cfg || cfg.jenis === 'tidak_ada') return;
  const count = clamp(cfg.jumlah ?? 24, 0, 90);
  const color = cfg.warna || (cfg.jenis === 'hujan' ? '#d4e6f5' : '#ffe38c');

  ctx.save();
  if (cfg.jenis === 'hujan') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < count; i++) {
      const rx = deterministicHash(i * 3.7 + 0.9) * W * 1.2 - W * 0.1;
      const speed = 640 + deterministicHash(i * 2.1) * 260;
      const ry = ((deterministicHash(i * 5.9) * H + t * speed) % (H + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 12, ry + 34);
      ctx.stroke();
    }
  } else if (cfg.jenis === 'kunang' || cfg.jenis === 'bintang') {
    for (let i = 0; i < count; i++) {
      const bx = deterministicHash(i * 4.3 + 2.1) * W;
      const by = deterministicHash(i * 7.1 + 1.5) * H * 0.78;
      const fx = bx + Math.sin(t * 1.1 + i * 2.3) * 26;
      const fy = by + Math.cos(t * 0.9 + i * 1.7) * 18;
      const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3.4 + i));
      const r = 2.5 + deterministicHash(i * 6.4) * 3.2;
      ctx.globalAlpha = pulse * 0.85;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(fx, fy, r * 2.2, 0, Math.PI * 2);
      ctx.globalAlpha = pulse * 0.25;
      ctx.fill();
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // daun, kelopak, salju, debu
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const base = deterministicHash(i * 5.3) * W;
      const speedY = cfg.jenis === 'debu' ? 18 : cfg.jenis === 'salju' ? 42 : 68;
      const drift = Math.sin(t * 1.6 + i * 1.9) * 32;
      const px = (base + drift + W) % W;
      const py = ((deterministicHash(i * 8.2) * H + t * speedY) % (H + 40)) - 20;
      const r = cfg.jenis === 'debu' ? 2.5 : cfg.jenis === 'salju' ? 4.5 : 7;
      ctx.globalAlpha = cfg.jenis === 'debu' ? 0.42 : 0.78;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 1.5 + i);
      ctx.beginPath();
      ctx.ellipse(0, 0, r, cfg.jenis === 'salju' ? r : r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

// ---------- Speech Bubbles, Cards & Safe Outlined Subtitles ----------

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  anchorY: number,
  W: number,
  H: number,
  ink: string,
  localSec: number,
): void {
  const enter = easeOutBack(clamp(localSec / 0.28, 0, 1));
  if (enter <= 0.02) return;

  ctx.save();
  ctx.font = `700 ${Math.round(W * 0.036)}px "Plus Jakarta Sans", "Montserrat", sans-serif`;
  const maxTextW = W * 0.44;
  const lines = wrapText(ctx, text, maxTextW);
  const lineH = Math.round(W * 0.048);
  const padX = Math.round(W * 0.036);
  const padY = Math.round(W * 0.022);
  let longest = 0;
  for (const l of lines) {
    longest = Math.max(longest, ctx.measureText(l).width);
  }
  const bw = longest + padX * 2;
  const bh = lines.length * lineH + padY * 2;
  const bx = clamp(anchorX - bw / 2, W * 0.05, W * 0.95 - bw);
  const by = clamp(anchorY - bh - 26, H * 0.09, H * 0.54 - bh);

  ctx.translate(anchorX, anchorY - 12);
  ctx.scale(enter, enter);
  ctx.translate(-anchorX, -(anchorY - 12));

  // Tail
  ctx.fillStyle = '#fffdf8';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  drawRoundRect(ctx, bx, by, bw, bh, 20);
  ctx.fill();
  ctx.stroke();

  const tailX = clamp(anchorX, bx + 24, bx + bw - 24);
  ctx.beginPath();
  ctx.moveTo(tailX - 10, by + bh - 2);
  ctx.lineTo(tailX, by + bh + 18);
  ctx.lineTo(tailX + 12, by + bh - 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tailX - 10, by + bh);
  ctx.lineTo(tailX, by + bh + 18);
  ctx.lineTo(tailX + 12, by + bh);
  ctx.stroke();

  // Text
  ctx.fillStyle = '#1f1916';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  lines.forEach((line, idx) => {
    ctx.fillText(line, bx + bw / 2, by + padY + idx * lineH);
  });

  ctx.restore();
}

function drawCardOverlay(
  ctx: CanvasRenderingContext2D,
  shot: Kartun2DShot,
  story: Kartun2DStory,
  W: number,
  H: number,
  localSec: number,
  dur: number,
  ink: string,
  accent: string,
): void {
  if (!shot.kartu) return;
  const fadeIn = clamp(localSec / 0.32, 0, 1);
  const fadeOut = shot.kartu === 'outro' ? clamp((dur - localSec) / 0.38, 0, 1) : 1;
  const alpha = fadeIn * fadeOut;

  const title =
    shot.judulKartu ||
    (shot.kartu === 'intro' ? story.judul || 'Cerita Baru' : 'Bersambung');
  const subtitle =
    shot.subjudulKartu ||
    (shot.kartu === 'intro'
      ? story.part
        ? `Bagian ${story.part}`
        : ''
      : story.bersambung
        ? `Lanjut di Bagian ${(story.part ?? 1) + 1}`
        : 'Terima kasih sudah menonton');

  ctx.save();
  ctx.globalAlpha = alpha;

  const pop = 0.9 + 0.1 * easeOutBack(clamp(localSec / 0.45, 0, 1));
  const cy = shot.kartu === 'intro' ? H * 0.24 : H * 0.36;

  ctx.translate(W / 2, cy);
  ctx.scale(pop, pop);

  ctx.font = `800 ${Math.round(W * 0.068)}px "Montserrat", "Plus Jakarta Sans", sans-serif`;
  const lines = wrapText(ctx, title, W * 0.72);
  const lineH = Math.round(W * 0.082);
  const cardW = Math.min(W * 0.84, Math.max(W * 0.56, 360));
  const cardH = lines.length * lineH + (subtitle ? 74 : 46);

  drawRoundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 22);
  ctx.fillStyle = shot.kartu === 'intro' ? 'rgba(28, 22, 18, 0.84)' : 'rgba(24, 19, 15, 0.88)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#fff9ec';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textStartY = -(lines.length - 1) * (lineH / 2) - (subtitle ? 12 : 0);
  lines.forEach((line, idx) => {
    const ly = textStartY + idx * lineH;
    ctx.strokeText(line, 0, ly);
    ctx.fillText(line, 0, ly);
  });

  if (subtitle) {
    ctx.font = `700 ${Math.round(W * 0.032)}px "Plus Jakarta Sans", "Montserrat", sans-serif`;
    ctx.fillStyle = accent;
    ctx.fillText(subtitle, 0, cardH / 2 - 26);
  }

  ctx.restore();
}

function drawSubtitles(
  ctx: CanvasRenderingContext2D,
  shot: Kartun2DShot,
  story: Kartun2DStory,
  W: number,
  H: number,
  progress: number,
): void {
  const texts = shot.teks ?? [];
  if (texts.length === 0) return;
  const idx = Math.min(texts.length - 1, Math.floor(progress * texts.length));
  const text = texts[idx]?.trim();
  if (!text) return;

  const style = story.gaya ?? {};
  const textY = clamp(style.teksY ?? 0.83, 0.7, 0.92) * H;
  const fill = style.teksWarna || '#ffffff';
  const outline = style.teksTepi || '#1b1410';
  const fontSize = Math.round(W * 0.049);

  ctx.save();
  ctx.font = `800 ${fontSize}px "Montserrat", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const lines = wrapText(ctx, text, W * 0.86);
  const lineH = fontSize * 1.24;
  const startY = textY - ((lines.length - 1) * lineH) / 2;

  lines.forEach((line, i) => {
    const ly = startY + i * lineH;
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(6, Math.round(fontSize * 0.24));
    ctx.strokeText(line, W / 2, ly);
    ctx.fillStyle = fill;
    ctx.fillText(line, W / 2, ly);
  });

  ctx.restore();
}

// ---------- Public Engine API ----------

export function renderKartun2DFrame(
  canvas: HTMLCanvasElement,
  story: Kartun2DStory,
  tSec: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  if (W <= 0 || H <= 0) return;

  const slice = findShotAtTime(story, Math.max(0, tSec));
  const { shot, localSec, durationSec, progress } = slice;
  const style = story.gaya ?? {};
  const mood: Kartun2DMoodId = shot.suasana ?? style.suasana ?? 'senja';
  const pal = MOOD_PALETTES[mood] ?? MOOD_PALETTES.senja;
  const ink = style.garisTinta || '#241c18';
  const accent = style.aksen || '#ffd23f';
  const skyTop = style.langitAtas || pal.skyTop;
  const skyBottom = style.langitBawah || pal.skyBottom;
  const groundColor = style.tanah || pal.ground;

  const cam = computeKartun2DCamera(shot.kamera, progress, W, H);
  const parallaxX = -cam.offsetX * 0.6;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // Camera transform around center
  ctx.save();
  ctx.translate(W / 2 + cam.offsetX, H / 2 + cam.offsetY);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-W / 2, -H / 2);

  // 1. Layered background
  drawBackground(ctx, W, H, shot.latar, pal, skyTop, skyBottom, groundColor, ink, tSec, parallaxX);

  // 2. Back props
  const props = shot.properti ?? [];
  for (const prop of props) {
    drawProp(ctx, prop, W, H, ink, pal, tSec);
  }

  // 3. Characters sorted by y-depth
  const sortedActors = [...shot.aktor].sort((a, b) => (a.y ?? 0.75) - (b.y ?? 0.75));
  const bubbles: Array<{ text: string; x: number; y: number }> = [];
  for (const actor of sortedActors) {
    const def: Kartun2DCharacter = story.tokoh[actor.id] ?? {
      nama: actor.id,
      kulit: '#dfb08a',
      rambut: '#231a16',
      modelRambut: 'pendek',
      baju: '#2a908c',
      modelBaju: 'kaos',
      celana: '#2b394a',
      tinggi: 1,
    };
    const anchor = drawCharacter(ctx, actor, def, W, H, ink, tSec, progress, localSec);
    if (actor.balon && actor.balon.trim()) {
      bubbles.push({ text: actor.balon.trim(), x: anchor.headTopX, y: anchor.headTopY });
    }
  }

  // 4. Particles (weather / mood)
  drawParticles(ctx, shot.partikel ?? style.partikel, W, H, tSec);

  // 5. Speech bubbles (screen-safe clamped)
  for (const b of bubbles) {
    drawSpeechBubble(ctx, b.text, b.x, b.y, W, H, ink, localSec);
  }

  ctx.restore(); // End camera transform

  // 6. Subtle mood tint wash
  if (pal.tintAlpha > 0) {
    ctx.fillStyle = pal.tint;
    ctx.globalAlpha = pal.tintAlpha;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  // 7. Gentle storybook paper grain overlay
  const grainAmount = clamp(style.butiranKertas ?? 0.14, 0, 0.45);
  if (grainAmount > 0.01) {
    const tile = getPaperGrainTile();
    if (tile) {
      const pattern = ctx.createPattern(tile, 'repeat');
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = grainAmount;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }
  }

  // 8. Soft vignette for framing focus
  const vignette = clamp(style.vinyet ?? 0.28, 0, 0.85);
  if (vignette > 0.01) {
    const vig = ctx.createRadialGradient(
      W / 2,
      H * 0.46,
      W * 0.28,
      W / 2,
      H * 0.5,
      Math.max(W, H) * 0.72,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(14, 10, 8, ${vignette.toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  // 9. Intro / Outro story cards
  drawCardOverlay(ctx, shot, story, W, H, localSec, durationSec, ink, accent);

  // 10. Safe bottom subtitles
  drawSubtitles(ctx, shot, story, W, H, progress);

  // 11. Subtle watermark if provided
  if (story.watermark && story.watermark.trim()) {
    ctx.save();
    ctx.font = `600 ${Math.round(W * 0.025)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(story.watermark.trim(), W - 20, 18);
    ctx.restore();
  }

  // 12. Quick fade-in on intro start / fade-out on outro end
  if (shot.kartu === 'intro' && localSec < 0.28) {
    ctx.fillStyle = `rgba(14, 10, 8, ${(1 - localSec / 0.28).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);
  } else if (shot.kartu === 'outro' && durationSec - localSec < 0.35) {
    ctx.fillStyle = `rgba(14, 10, 8, ${(1 - (durationSec - localSec) / 0.35).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.restore();
}

export function captureKartun2DShotFrames(
  story: Kartun2DStory,
  options?: { maxWidth?: number; quality?: number },
): CapturedShotFrame[] {
  const maxWidth = options?.maxWidth ?? 360;
  const quality = options?.quality ?? 0.72;
  const timeline = computeKartun2DTimeline(story);
  const scale = Math.min(1, maxWidth / Math.max(1, timeline.width));
  const w = Math.max(160, Math.round(timeline.width * scale));
  const h = Math.max(160, Math.round(timeline.height * scale));

  const offscreen = document.createElement('canvas');
  offscreen.width = w;
  offscreen.height = h;

  const frames: CapturedShotFrame[] = [];
  for (let i = 0; i < story.shots.length; i++) {
    const startSec = timeline.starts[i] ?? 0;
    const dur = Math.max(0.2, Number(story.shots[i].durasi) || 3);
    const midSec = startSec + dur * 0.5;
    renderKartun2DFrame(offscreen, story, midSec);
    const dataUrl = offscreen.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    frames.push({
      shotIndex: i,
      frameIndex: Math.round(midSec * timeline.fps),
      mimeType: 'image/jpeg',
      data: base64,
    });
  }
  return frames;
}
