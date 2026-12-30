import type {
  CameraAngle,
  CapabilityItem,
  CapabilityReport,
  FontLoadStatus,
  RawCapabilities,
  Shot,
  Story,
  StoryTimeline,
} from '../types/story';

const ANGLE_LABELS: Record<CameraAngle, string> = {
  drone: 'Drone',
  hero_rendah: 'Hero Rendah',
  bahu: 'Melalui Bahu',
  makro: 'Makro',
  miring: 'Miring',
  sejajar: 'Sejajar',
  atas: 'Dari Atas',
  naik: 'Naik',
};

export function getAngleLabel(angle?: Shot['angle']): string {
  if (!angle) return 'Adegan';
  return ANGLE_LABELS[angle] ?? angle;
}

export function isKetikKodeShot(shot?: Partial<Shot>): boolean {
  if (!shot) return false;
  return shot.tipe === 'ketik_kode' || (!shot.angle && Array.isArray(shot.baris));
}

export function getShotDisplayLabel(shot?: Partial<Shot>): string {
  if (!shot) return 'Adegan';
  if (isKetikKodeShot(shot)) {
    return Array.isArray(shot.beat) && shot.beat.length > 0 ? 'Sinkron Beat' : 'Ketik Kode';
  }
  return getAngleLabel(shot.angle);
}

/**
 * Counts visible characters across ketik_kode lines (excluding *highlight* asterisks).
 */
export function ketikKodeVisibleCharCount(baris?: string[]): number {
  if (!Array.isArray(baris)) return 0;
  let count = 0;
  for (const line of baris) {
    if (typeof line !== 'string') continue;
    count += line.replace(/\*/g, '').length;
  }
  return count;
}

export function computeKetikKodeDuration(shot: Partial<Shot>): number {
  const explicit = Number(shot.durasi);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const rawHold = Number(shot.jeda_akhir);
  const hold = Number.isFinite(rawHold) && rawHold >= 0 ? rawHold : 2.5;
  if (Array.isArray(shot.waktu) && shot.waktu.length > 0) {
    let lastWaktu = 0;
    for (const v of shot.waktu) {
      const n = Number(v);
      if (Number.isFinite(n) && n > lastWaktu) lastWaktu = n;
    }
    return Math.max(0.5, lastWaktu + Math.max(1.5, hold));
  }
  const rawSpeed = Number(shot.kecepatan_ketik);
  const speed = Number.isFinite(rawSpeed) && rawSpeed > 0 ? rawSpeed : 16;
  const chars = ketikKodeVisibleCharCount(shot.baris);
  return Math.max(0.5, chars / speed + hold);
}

export function getShotDurationSeconds(shot: Shot): number {
  if (isKetikKodeShot(shot)) {
    return computeKetikKodeDuration(shot);
  }
  return Math.max(0, Number(shot.durasi) || 0);
}

export function computeStoryTimeline(story: Story): StoryTimeline {
  const [width, height] = story.ukuran ?? [720, 1280];
  const fps = Math.max(1, Number(story.fps) || 24);
  const starts: number[] = [];
  let totalSeconds = 0;

  for (const shot of story.shots) {
    starts.push(totalSeconds);
    totalSeconds += getShotDurationSeconds(shot);
  }

  return {
    starts,
    totalSeconds,
    totalFrames: Math.round(totalSeconds * fps),
    width,
    height,
    fps,
  };
}

export function getShotIndexAtFrame(
  timeline: StoryTimeline,
  frameIndex: number,
): number {
  if (timeline.starts.length === 0) return 0;
  const clampedFrame = Math.max(0, Math.min(frameIndex, Math.max(0, timeline.totalFrames - 1)));
  const t = clampedFrame / timeline.fps;
  let n = timeline.starts.length - 1;
  while (n > 0 && timeline.starts[n] > t + 1e-6) {
    n--;
  }
  return n;
}

/**
 * Computes a showcase frame index inside a shot that avoids the solid-black
 * fade-in on intro cards (0..0.3s) and fade-out on outro cards (last 0.35s).
 */
export function getSafeShotPreviewFrame(
  story: Story,
  timeline: StoryTimeline,
  shotIndex: number,
): number {
  const clampedIndex = Math.max(0, Math.min(shotIndex, story.shots.length - 1));
  const shot = story.shots[clampedIndex];
  const startSec = timeline.starts[clampedIndex] ?? 0;
  const dur = getShotDurationSeconds(shot);
  let offsetSec = Math.min(0.4, dur * 0.25);

  if (isKetikKodeShot(shot)) {
    if (Array.isArray(shot.waktu) && shot.waktu.length > 0) {
      const targetIdx = Math.min(
        shot.waktu.length - 1,
        Math.floor(shot.waktu.length * 0.55),
      );
      const t = Number(shot.waktu[targetIdx]);
      offsetSec = Number.isFinite(t)
        ? Math.max(0.2, Math.min(dur - 0.2, t + 0.65))
        : dur * 0.6;
    } else {
      const rawHold = Number(shot.jeda_akhir);
      const hold = Number.isFinite(rawHold) && rawHold >= 0 ? rawHold : 2.5;
      const typeDuration = Math.max(0.2, dur - hold);
      offsetSec = Math.min(dur * 0.78, typeDuration * 0.75);
    }
  } else if (shot.kartu === 'intro') {
    // Wait until both PART badge and judul papan finish scaling in (0.3s + ~0.45s)
    offsetSec = Math.min(Math.max(0.95, dur * 0.45), Math.max(0.35, dur - 0.3));
  } else if (shot.kartu === 'outro') {
    // Wait until BERSAMBUNG + Lanjut di PART N pop in, before closing fade-out
    offsetSec = Math.min(Math.max(1.15, dur * 0.55), Math.max(0.45, dur - 0.5));
  } else if (shot.angle === 'makro') {
    offsetSec = dur * 0.45;
  }

  const targetFrame = Math.round((startSec + offsetSec) * timeline.fps);
  return Math.max(0, Math.min(targetFrame, Math.max(0, timeline.totalFrames - 1)));
}

export function formatTimecode(frameIndex: number, fps: number): string {
  const safeFps = Math.max(1, fps);
  const safeFrame = Math.max(0, Math.floor(frameIndex));
  const totalSeconds = safeFrame / safeFps;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const frameRemainder = safeFrame % Math.round(safeFps);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const ff = String(frameRemainder).padStart(2, '0');
  return `${mm}:${ss}.${ff}`;
}

export function evaluateCapabilities(
  raw: RawCapabilities,
  fontStatus: FontLoadStatus,
): CapabilityReport {
  const blockingErrors: string[] = [];
  const warnings: string[] = [];
  const items: CapabilityItem[] = [];

  if (raw.webgl2) {
    items.push({
      id: 'webgl2',
      label: 'WebGL2',
      status: 'ok',
      detail: 'Tersedia untuk menggambar adegan 3D dan bayangan.',
    });
  } else {
    blockingErrors.push(
      'Browser Anda belum mendukung WebGL2. Gunakan Chrome, Edge, Firefox, atau Safari versi terbaru dengan akselerasi grafis aktif.',
    );
    items.push({
      id: 'webgl2',
      label: 'WebGL2',
      status: 'error',
      detail: 'Tidak didukung pada browser ini.',
    });
  }

  if (raw.canvas2d) {
    items.push({
      id: 'canvas2d',
      label: 'Canvas 2D',
      status: 'ok',
      detail: 'Siap menyusun teks, label, dan lapisan efek cahaya.',
    });
  } else {
    blockingErrors.push(
      'Browser Anda tidak mendukung Canvas 2D sehingga gambar akhir tidak dapat ditampilkan.',
    );
    items.push({
      id: 'canvas2d',
      label: 'Canvas 2D',
      status: 'error',
      detail: 'Tidak tersedia.',
    });
  }

  if (fontStatus === 'loaded') {
    items.push({
      id: 'font',
      label: 'Font Montserrat 800',
      status: 'ok',
      detail: 'Berhasil dimuat dan siap dipakai pada teks video.',
    });
  } else if (fontStatus === 'loading') {
    items.push({
      id: 'font',
      label: 'Font Montserrat 800',
      status: 'warning',
      detail: 'Sedang memuat berkas font...',
    });
  } else if (fontStatus === 'fallback') {
    warnings.push(
      'Font Montserrat 800 belum dapat dimuat (kemungkinan tanpa koneksi internet). Teks sementara memakai font pengganti.',
    );
    items.push({
      id: 'font',
      label: 'Font Montserrat 800',
      status: 'warning',
      detail: 'Memakai font pengganti sementara.',
    });
  } else {
    warnings.push(
      'Gagal memuat font Montserrat 800. Periksa koneksi internet lalu muat ulang mesin.',
    );
    items.push({
      id: 'font',
      label: 'Font Montserrat 800',
      status: 'warning',
      detail: 'Gagal dimuat, menggunakan font cadangan.',
    });
  }

  if (raw.webCodecsVideo && raw.webCodecsAudio) {
    items.push({
      id: 'webcodecs',
      label: 'WebCodecs (Tahap 3–4)',
      status: 'ok',
      detail: 'Browser mendukung encode video H.264 dan audio di perangkat.',
    });
  } else if (raw.webCodecsVideo) {
    items.push({
      id: 'webcodecs',
      label: 'WebCodecs (Tahap 3–4)',
      status: 'warning',
      detail: 'VideoEncoder tersedia, tetapi AudioEncoder belum didukung.',
    });
  } else {
    items.push({
      id: 'webcodecs',
      label: 'WebCodecs (Tahap 3–4)',
      status: 'warning',
      detail: 'Belum didukung browser ini. Pratinjau Tahap 1 tetap berjalan normal.',
    });
  }

  return {
    canRunStage1: raw.webgl2 && raw.canvas2d,
    blockingErrors,
    warnings,
    items,
  };
}
