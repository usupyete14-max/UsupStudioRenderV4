import {
  KARTUN2D_ACCESSORIES,
  KARTUN2D_ACTIONS,
  KARTUN2D_BACKGROUNDS,
  KARTUN2D_CAMERAS,
  KARTUN2D_EXPRESSIONS,
  KARTUN2D_HAIR_STYLES,
  KARTUN2D_MOODS,
  KARTUN2D_OUTFIT_STYLES,
  KARTUN2D_PARTICLES,
  KARTUN2D_PROPS,
  type Kartun2DAccessory,
  type Kartun2DAction,
  type Kartun2DActorPlacement,
  type Kartun2DBackgroundId,
  type Kartun2DCameraId,
  type Kartun2DCharacter,
  type Kartun2DExpression,
  type Kartun2DHairStyle,
  type Kartun2DMoodId,
  type Kartun2DOutfitStyle,
  type Kartun2DParticleConfig,
  type Kartun2DParticleKind,
  type Kartun2DPropKind,
  type Kartun2DPropPlacement,
  type Kartun2DShot,
  type Kartun2DStory,
  type Kartun2DStyle,
  type Kartun2DValidationResult,
} from '../types/kartun2d';
import type { StoryTimeline } from '../types/story';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && HEX_COLOR_RE.test(v.trim());
}

function pickEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  if (typeof value === 'string') {
    const clean = value.trim().toLowerCase() as T;
    if (allowed.includes(clean)) return clean;
  }
  return fallback;
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function computeJsonLineSnippet(raw: string, needle?: string): string | undefined {
  if (!needle) return raw.slice(0, 160).trim() || undefined;
  const idx = raw.indexOf(needle);
  if (idx < 0) return raw.slice(0, 160).trim() || undefined;
  const start = Math.max(0, idx - 40);
  const end = Math.min(raw.length, idx + 120);
  return raw.slice(start, end).trim();
}

export function computeKartun2DTimeline(story: Kartun2DStory): StoryTimeline {
  const [width, height] = story.ukuran ?? [720, 1280];
  const fps = Math.max(1, Math.round(Number(story.fps) || 24));
  const starts: number[] = [];
  let totalSeconds = 0;

  for (const shot of story.shots) {
    starts.push(totalSeconds);
    totalSeconds += Math.max(0.1, Number(shot.durasi) || 0);
  }

  return {
    starts,
    totalSeconds,
    totalFrames: Math.max(1, Math.round(totalSeconds * fps)),
    width,
    height,
    fps,
  };
}

export function getSafeKartun2DPreviewFrame(
  story: Kartun2DStory,
  timeline: StoryTimeline,
  shotIndex: number,
): number {
  if (story.shots.length === 0) return 0;
  const clampedIdx = Math.max(0, Math.min(shotIndex, story.shots.length - 1));
  const shot = story.shots[clampedIdx];
  const startSec = timeline.starts[clampedIdx] ?? 0;
  let offsetSec = Math.min(0.8, Math.max(0.25, shot.durasi * 0.35));

  if (shot.kartu === 'intro') {
    offsetSec = Math.min(Math.max(1.0, shot.durasi * 0.5), Math.max(0.35, shot.durasi - 0.35));
  } else if (shot.kartu === 'outro') {
    offsetSec = Math.min(Math.max(1.0, shot.durasi * 0.5), Math.max(0.35, shot.durasi - 0.45));
  }

  const target = Math.round((startSec + offsetSec) * timeline.fps);
  return Math.max(0, Math.min(target, Math.max(0, timeline.totalFrames - 1)));
}

function validateParticle(
  raw: unknown,
  location: string,
): { ok: true; value: Kartun2DParticleConfig } | { ok: false; location: string; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, location, message: 'Pengaturan partikel harus berupa objek.' };
  }
  const jenis = pickEnum<Kartun2DParticleKind>(raw.jenis, KARTUN2D_PARTICLES, 'tidak_ada');
  if (raw.warna !== undefined && !isHexColor(raw.warna)) {
    return { ok: false, location: `${location}.warna`, message: 'Warna partikel wajib format hex (#RRGGBB).' };
  }
  return {
    ok: true,
    value: {
      jenis,
      ...(isHexColor(raw.warna) ? { warna: raw.warna.trim() } : {}),
      ...(raw.jumlah !== undefined ? { jumlah: Math.round(clampNum(raw.jumlah, 0, 90, 24)) } : {}),
    },
  };
}

export function parseAndValidateKartun2DStory(rawText: string): Kartun2DValidationResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: { location: 'JSON', message: 'Isi JSON cerita Kartun 2D masih kosong.' },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      ok: false,
      error: {
        location: 'JSON',
        message:
          err instanceof Error
            ? `Format JSON tidak valid: ${err.message}`
            : 'Format JSON tidak valid.',
        snippet: trimmed.slice(0, 160),
      },
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: { location: 'akar', message: 'Akar JSON harus berupa objek { ... }.' },
    };
  }

  // ukuran
  let width = 720;
  let height = 1280;
  if (parsed.ukuran !== undefined) {
    if (!Array.isArray(parsed.ukuran) || parsed.ukuran.length !== 2) {
      return {
        ok: false,
        error: { location: 'ukuran', message: '"ukuran" harus berupa array 2 angka, contoh [720, 1280].' },
      };
    }
    const w = Math.round(Number(parsed.ukuran[0]));
    const h = Math.round(Number(parsed.ukuran[1]));
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 120 || h < 120) {
      return {
        ok: false,
        error: { location: 'ukuran', message: 'Lebar dan tinggi pada "ukuran" minimal 120 piksel.' },
      };
    }
    width = w % 2 === 0 ? w : w - 1;
    height = h % 2 === 0 ? h : h - 1;
  }

  // fps
  const fpsRaw = parsed.fps === undefined ? 24 : Number(parsed.fps);
  if (!Number.isFinite(fpsRaw) || fpsRaw < 1 || fpsRaw > 60) {
    return {
      ok: false,
      error: { location: 'fps', message: '"fps" harus berupa angka antara 1 sampai 60.' },
    };
  }
  const fps = Math.round(fpsRaw);

  // gaya
  let gaya: Kartun2DStyle | undefined;
  if (parsed.gaya !== undefined) {
    if (!isPlainObject(parsed.gaya)) {
      return { ok: false, error: { location: 'gaya', message: '"gaya" harus berupa objek.' } };
    }
    const colorFields = [
      'langitAtas',
      'langitBawah',
      'tanah',
      'aksen',
      'garisTinta',
      'teksWarna',
      'teksTepi',
    ] as const;
    const styleObj: Kartun2DStyle = {};
    if (parsed.gaya.suasana !== undefined) {
      styleObj.suasana = pickEnum<Kartun2DMoodId>(parsed.gaya.suasana, KARTUN2D_MOODS, 'senja');
    }
    for (const key of colorFields) {
      const val = parsed.gaya[key];
      if (val !== undefined) {
        if (!isHexColor(val)) {
          return {
            ok: false,
            error: {
              location: `gaya.${key}`,
              message: `Warna "${key}" wajib format hex (#RRGGBB atau #RGB).`,
              snippet: computeJsonLineSnippet(trimmed, String(val)),
            },
          };
        }
        styleObj[key] = val.trim();
      }
    }
    if (parsed.gaya.teksY !== undefined) {
      styleObj.teksY = clampNum(parsed.gaya.teksY, 0.7, 0.92, 0.83);
    }
    if (parsed.gaya.vinyet !== undefined) {
      styleObj.vinyet = clampNum(parsed.gaya.vinyet, 0, 0.85, 0.28);
    }
    if (parsed.gaya.butiranKertas !== undefined) {
      styleObj.butiranKertas = clampNum(parsed.gaya.butiranKertas, 0, 0.45, 0.14);
    }
    if (parsed.gaya.partikel !== undefined) {
      const pRes = validateParticle(parsed.gaya.partikel, 'gaya.partikel');
      if (!pRes.ok) {
        return { ok: false, error: { location: pRes.location, message: pRes.message } };
      }
      styleObj.partikel = pRes.value;
    }
    gaya = styleObj;
  }

  // tokoh
  const tokoh: Record<string, Kartun2DCharacter> = {};
  if (parsed.tokoh !== undefined) {
    if (!isPlainObject(parsed.tokoh)) {
      return {
        ok: false,
        error: { location: 'tokoh', message: '"tokoh" harus berupa objek peta ID tokoh ke cirinya.' },
      };
    }
    for (const [id, rawChar] of Object.entries(parsed.tokoh)) {
      if (!isPlainObject(rawChar)) {
        return {
          ok: false,
          error: { location: `tokoh.${id}`, message: `Data tokoh "${id}" harus berupa objek.` },
        };
      }
      const colorChecks: Array<[string, unknown]> = [
        ['kulit', rawChar.kulit],
        ['rambut', rawChar.rambut],
        ['baju', rawChar.baju],
        ['celana', rawChar.celana],
      ];
      for (const [field, val] of colorChecks) {
        if (val !== undefined && !isHexColor(val)) {
          return {
            ok: false,
            error: {
              location: `tokoh.${id}.${field}`,
              message: `Warna "${field}" milik tokoh "${id}" wajib format hex (#RRGGBB).`,
            },
          };
        }
      }
      if (rawChar.warnaAksesori !== undefined && !isHexColor(rawChar.warnaAksesori)) {
        return {
          ok: false,
          error: {
            location: `tokoh.${id}.warnaAksesori`,
            message: `Warna aksesori tokoh "${id}" wajib format hex (#RRGGBB).`,
          },
        };
      }

      tokoh[id] = {
        nama: typeof rawChar.nama === 'string' && rawChar.nama.trim() ? rawChar.nama.trim() : id,
        kulit: isHexColor(rawChar.kulit) ? rawChar.kulit.trim() : '#e2b492',
        rambut: isHexColor(rawChar.rambut) ? rawChar.rambut.trim() : '#241b17',
        modelRambut: pickEnum<Kartun2DHairStyle>(rawChar.modelRambut, KARTUN2D_HAIR_STYLES, 'pendek'),
        baju: isHexColor(rawChar.baju) ? rawChar.baju.trim() : '#2b8a87',
        modelBaju: pickEnum<Kartun2DOutfitStyle>(rawChar.modelBaju, KARTUN2D_OUTFIT_STYLES, 'kaos'),
        celana: isHexColor(rawChar.celana) ? rawChar.celana.trim() : '#2c3a4f',
        aksesori: pickEnum<Kartun2DAccessory>(rawChar.aksesori, KARTUN2D_ACCESSORIES, 'tidak_ada'),
        ...(isHexColor(rawChar.warnaAksesori) ? { warnaAksesori: rawChar.warnaAksesori.trim() } : {}),
        tinggi: clampNum(rawChar.tinggi, 0.72, 1.25, 1),
      };
    }
  }

  // shots
  if (!Array.isArray(parsed.shots) || parsed.shots.length === 0) {
    return {
      ok: false,
      error: { location: 'shots', message: '"shots" wajib berupa array berisi minimal 1 adegan.' },
    };
  }

  const shots: Kartun2DShot[] = [];
  for (let i = 0; i < parsed.shots.length; i++) {
    const rawShot: unknown = parsed.shots[i];
    const loc = `shots[${i}]`;
    if (!isPlainObject(rawShot)) {
      return { ok: false, error: { location: loc, message: `Adegan ke-${i + 1} harus berupa objek.` } };
    }

    const durasi = Number(rawShot.durasi);
    if (!Number.isFinite(durasi) || durasi <= 0) {
      return {
        ok: false,
        error: {
          location: `${loc}.durasi`,
          message: `Durasi adegan ke-${i + 1} harus berupa angka lebih dari 0 detik.`,
        },
      };
    }

    const latar = pickEnum<Kartun2DBackgroundId>(rawShot.latar, KARTUN2D_BACKGROUNDS, 'taman');
    const kamera = pickEnum<Kartun2DCameraId>(rawShot.kamera, KARTUN2D_CAMERAS, 'lebar');
    const suasana =
      rawShot.suasana !== undefined
        ? pickEnum<Kartun2DMoodId>(rawShot.suasana, KARTUN2D_MOODS, gaya?.suasana ?? 'siang')
        : undefined;

    const aktorList: Kartun2DActorPlacement[] = [];
    if (Array.isArray(rawShot.aktor)) {
      for (let j = 0; j < rawShot.aktor.length; j++) {
        const rawActor: unknown = rawShot.aktor[j];
        if (!isPlainObject(rawActor) || typeof rawActor.id !== 'string' || !rawActor.id.trim()) {
          return {
            ok: false,
            error: {
              location: `${loc}.aktor[${j}]`,
              message: `Setiap aktor pada adegan ke-${i + 1} wajib memiliki "id" string.`,
            },
          };
        }
        const id = rawActor.id.trim();
        if (!tokoh[id]) {
          // Ensure unknown character IDs still render consistently with a deterministic default profile
          tokoh[id] = {
            nama: id,
            kulit: '#dfb18c',
            rambut: '#231b18',
            modelRambut: 'pendek',
            baju: '#d97254',
            modelBaju: 'kaos',
            celana: '#2f3d4c',
            aksesori: 'tidak_ada',
            tinggi: 1,
          };
        }
        aktorList.push({
          id,
          x: clampNum(rawActor.x, 0.08, 0.92, 0.5),
          ...(rawActor.keX !== undefined ? { keX: clampNum(rawActor.keX, 0.08, 0.92, 0.5) } : {}),
          y: clampNum(rawActor.y, 0.58, 0.84, 0.74),
          skala: clampNum(rawActor.skala, 0.55, 1.65, 1),
          arah: rawActor.arah === -1 ? -1 : 1,
          aksi: pickEnum<Kartun2DAction>(rawActor.aksi, KARTUN2D_ACTIONS, 'diam'),
          ekspresi: pickEnum<Kartun2DExpression>(rawActor.ekspresi, KARTUN2D_EXPRESSIONS, 'senang'),
          bicara: Boolean(rawActor.bicara),
          ...(typeof rawActor.balon === 'string' && rawActor.balon.trim()
            ? { balon: rawActor.balon.trim().slice(0, 90) }
            : {}),
        });
      }
    }

    const propertiList: Kartun2DPropPlacement[] = [];
    if (Array.isArray(rawShot.properti)) {
      for (let k = 0; k < rawShot.properti.length; k++) {
        const rawProp = rawShot.properti[k];
        if (!isPlainObject(rawProp)) continue;
        if (rawProp.warna !== undefined && !isHexColor(rawProp.warna)) {
          return {
            ok: false,
            error: {
              location: `${loc}.properti[${k}].warna`,
              message: `Warna properti pada adegan ke-${i + 1} wajib format hex (#RRGGBB).`,
            },
          };
        }
        propertiList.push({
          jenis: pickEnum<Kartun2DPropKind>(rawProp.jenis, KARTUN2D_PROPS, 'pohon'),
          x: clampNum(rawProp.x, 0.04, 0.96, 0.5),
          y: clampNum(rawProp.y, 0.42, 0.86, 0.72),
          skala: clampNum(rawProp.skala, 0.45, 1.9, 1),
          ...(isHexColor(rawProp.warna) ? { warna: rawProp.warna.trim() } : {}),
          arah: rawProp.arah === -1 ? -1 : 1,
        });
      }
    }

    let partikel: Kartun2DParticleConfig | undefined;
    if (rawShot.partikel !== undefined) {
      const pRes = validateParticle(rawShot.partikel, `${loc}.partikel`);
      if (!pRes.ok) {
        return { ok: false, error: { location: pRes.location, message: pRes.message } };
      }
      partikel = pRes.value;
    }

    const teks = Array.isArray(rawShot.teks)
      ? rawShot.teks
          .filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
          .map((item) => item.trim())
      : undefined;

    const kartu =
      rawShot.kartu === 'intro' || rawShot.kartu === 'outro' ? rawShot.kartu : undefined;

    shots.push({
      durasi: clampNum(durasi, 0.5, 60, 3),
      latar,
      ...(suasana ? { suasana } : {}),
      kamera,
      ...(kartu ? { kartu } : {}),
      ...(typeof rawShot.judulKartu === 'string' && rawShot.judulKartu.trim()
        ? { judulKartu: rawShot.judulKartu.trim() }
        : {}),
      ...(typeof rawShot.subjudulKartu === 'string' && rawShot.subjudulKartu.trim()
        ? { subjudulKartu: rawShot.subjudulKartu.trim() }
        : {}),
      ...(typeof rawShot.label === 'string' && rawShot.label.trim()
        ? { label: rawShot.label.trim() }
        : {}),
      aktor: aktorList,
      ...(propertiList.length > 0 ? { properti: propertiList } : {}),
      ...(partikel ? { partikel } : {}),
      ...(teks && teks.length > 0 ? { teks } : {}),
      ...(typeof rawShot.fokus === 'string' && rawShot.fokus.trim()
        ? { fokus: rawShot.fokus.trim() }
        : {}),
    });
  }

  const story: Kartun2DStory = {
    mesin: 'kartun2d',
    ukuran: [width, height],
    fps,
    ...(parsed.part === null || typeof parsed.part === 'number' ? { part: parsed.part } : {}),
    ...(typeof parsed.judul === 'string' && parsed.judul.trim() ? { judul: parsed.judul.trim() } : {}),
    ...(typeof parsed.bersambung === 'boolean' ? { bersambung: parsed.bersambung } : {}),
    ...(typeof parsed.watermark === 'string' && parsed.watermark.trim()
      ? { watermark: parsed.watermark.trim() }
      : {}),
    ...(gaya ? { gaya } : {}),
    tokoh,
    shots,
  };

  return {
    ok: true,
    story,
    timeline: computeKartun2DTimeline(story),
  };
}
