import JSZip from 'jszip';

export const MAX_ENGINE_ZIP_BYTES = 60 * 1024 * 1024; // 60 MB (bundled three.js + fonts)
export const MAX_ENGINE_ENTRY_BYTES = 45 * 1024 * 1024; // 45 MB per file
export const DEFAULT_SCENE_DURATION_SECONDS = 3;

export interface EnginePackageManifest {
  nama: string;
  versi: number;
  mesin: string;
  contoh: string;
  format: string;
  lebar: number;
  tinggi: number;
  fps: number;
  api: string[];
  jaringan: boolean;
}

export interface EnginePackageV1 {
  id: string;
  kind: 'engine-v1';
  name: string;
  fileName: string;
  manifest: EnginePackageManifest;
  engineJs: string;
  sampleJson: string;
  formatMd: string;
  sizeBytes: number;
  createdAt: number;
}

export type ParseEnginePackageResult =
  | { ok: true; pkg: EnginePackageV1 }
  | { ok: false; message: string };

export interface VisualCheckScene {
  index: number;
  label: string;
  startSeconds: number;
  durationSeconds: number;
  sampleTimeSeconds: number;
}

function normalizeZipPath(entryPath: string): string {
  return entryPath.replace(/\\/g, '/').replace(/^\.\/+/, '');
}

function isSafeZipPath(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/')) return false;
  const parts = normalized.split('/');
  if (parts.some((p) => p === '..')) return false;
  return true;
}

function createPackageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `eng-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Checks whether the zip archive has a single top-level wrapper folder
 * (ignoring __MACOSX metadata entries) and returns the prefix to strip.
 */
function findWrapperPrefix(entries: JSZip.JSZipObject[]): string {
  const filePaths = entries
    .filter((entry) => {
      if (entry.dir) return false;
      const norm = normalizeZipPath(entry.name);
      const lowerParts = norm.toLowerCase().split('/');
      return !lowerParts.includes('__macosx') && norm.length > 0;
    })
    .map((entry) => normalizeZipPath(entry.name));

  if (filePaths.length === 0) return '';

  // If any file sits directly at root, no wrapper prefix exists
  if (filePaths.some((p) => !p.includes('/'))) return '';

  const firstSegments = new Set(filePaths.map((p) => p.split('/')[0]));
  if (firstSegments.size === 1) {
    return `${Array.from(firstSegments)[0]}/`;
  }
  return '';
}

function buildEntryLookup(
  zip: JSZip,
  wrapperPrefix: string,
): Map<string, JSZip.JSZipObject> {
  const map = new Map<string, JSZip.JSZipObject>();
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const norm = normalizeZipPath(entry.name);
    if (norm.toLowerCase().split('/').includes('__macosx')) continue;

    if (wrapperPrefix && norm.startsWith(wrapperPrefix)) {
      const stripped = norm.slice(wrapperPrefix.length);
      if (stripped) {
        map.set(stripped, entry);
        map.set(stripped.toLowerCase(), entry);
      }
    } else if (!wrapperPrefix) {
      map.set(norm, entry);
      map.set(norm.toLowerCase(), entry);
    }
  }
  return map;
}

function findEntryByManifestPath(
  lookup: Map<string, JSZip.JSZipObject>,
  rawPath: string,
): JSZip.JSZipObject | null {
  const normalized = normalizeZipPath(rawPath).replace(/^\/+/, '');
  return lookup.get(normalized) ?? lookup.get(normalized.toLowerCase()) ?? null;
}

function isValidNewFormatManifest(raw: unknown): raw is Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  const hasMesin = typeof rec.mesin === 'string' && rec.mesin.trim().length > 0;
  const hasApi = Array.isArray(rec.api);
  return hasMesin && hasApi;
}

/**
 * Inspects a .zip buffer to decide whether it uses the new v1 engine package format.
 * STRICT RULE: Considered new format ONLY when manifest.json exists (root or inside
 * a single wrapper folder) and contains both "mesin" and "api" fields.
 */
export async function detectZipPackageFormat(
  data: ArrayBuffer | Uint8Array,
): Promise<'engine-v1' | 'legacy'> {
  if (data.byteLength === 0) return 'legacy';

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    return 'legacy';
  }

  const entries = Object.values(zip.files);
  const wrapperPrefix = findWrapperPrefix(entries);
  const lookup = buildEntryLookup(zip, wrapperPrefix);
  const manifestEntry = findEntryByManifestPath(lookup, 'manifest.json');
  if (!manifestEntry) return 'legacy';

  try {
    const text = await manifestEntry.async('text');
    const parsed = JSON.parse(text) as unknown;
    return isValidNewFormatManifest(parsed) ? 'engine-v1' : 'legacy';
  } catch {
    return 'legacy';
  }
}

/**
 * Parses a v1 engine package .zip strictly using filenames, width, height, and fps
 * declared in manifest.json. Extra files (SKILL.md, scripts/, assets/) are ignored.
 * Never modifies engine.js content.
 */
export async function parseEnginePackageZipBuffer(
  data: ArrayBuffer | Uint8Array,
  fileName: string,
): Promise<ParseEnginePackageResult> {
  const byteLength = data.byteLength;
  if (byteLength === 0) {
    return { ok: false, message: 'File .zip kosong.' };
  }
  if (byteLength > MAX_ENGINE_ZIP_BYTES) {
    return {
      ok: false,
      message: 'Ukuran paket mesin .zip terlalu besar (maksimal 60 MB).',
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    return {
      ok: false,
      message: 'File tidak bisa dibaca sebagai arsip .zip yang valid.',
    };
  }

  const entries = Object.values(zip.files);
  for (const entry of entries) {
    const rawOriginalName = (
      entry as JSZip.JSZipObject & { unsafeOriginalName?: string }
    ).unsafeOriginalName;
    if (
      !isSafeZipPath(entry.name) ||
      (rawOriginalName && !isSafeZipPath(rawOriginalName))
    ) {
      return {
        ok: false,
        message: 'Arsip .zip berisi path file yang tidak aman.',
      };
    }
  }

  const wrapperPrefix = findWrapperPrefix(entries);
  const lookup = buildEntryLookup(zip, wrapperPrefix);

  const manifestEntry = findEntryByManifestPath(lookup, 'manifest.json');
  if (!manifestEntry) {
    return {
      ok: false,
      message: 'File wajib tidak ditemukan di dalam .zip: manifest.json.',
    };
  }

  let rawManifest: unknown;
  try {
    const manifestBytes = await manifestEntry.async('uint8array');
    if (manifestBytes.byteLength > MAX_ENGINE_ENTRY_BYTES) {
      return { ok: false, message: 'Berkas manifest.json terlalu besar.' };
    }
    rawManifest = JSON.parse(new TextDecoder('utf-8').decode(manifestBytes));
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `manifest.json tidak valid: ${err.message}`
          : 'manifest.json tidak dapat dibaca sebagai JSON.',
    };
  }

  if (!isValidNewFormatManifest(rawManifest)) {
    return {
      ok: false,
      message: 'manifest.json wajib memiliki kolom "mesin" dan "api".',
    };
  }

  const rec = rawManifest;
  const mesinPath = String(rec.mesin).trim();
  const contohPath = typeof rec.contoh === 'string' ? rec.contoh.trim() : '';
  const formatPath = typeof rec.format === 'string' ? rec.format.trim() : '';

  const missingManifestFields: string[] = [];
  if (!mesinPath) missingManifestFields.push('manifest.mesin');
  if (!contohPath) missingManifestFields.push('manifest.contoh');
  if (!formatPath) missingManifestFields.push('manifest.format');
  if (missingManifestFields.length > 0) {
    return {
      ok: false,
      message: `Kolom wajib belum diisi di manifest.json: ${missingManifestFields.join(', ')}.`,
    };
  }

  if (!isSafeZipPath(mesinPath) || !isSafeZipPath(contohPath) || !isSafeZipPath(formatPath)) {
    return {
      ok: false,
      message: 'Path file di dalam manifest.json tidak aman.',
    };
  }

  const mesinEntry = findEntryByManifestPath(lookup, mesinPath);
  const contohEntry = findEntryByManifestPath(lookup, contohPath);
  const formatEntry = findEntryByManifestPath(lookup, formatPath);

  const missingFiles: string[] = [];
  if (!mesinEntry) missingFiles.push(mesinPath);
  if (!contohEntry) missingFiles.push(contohPath);
  if (!formatEntry) missingFiles.push(formatPath);

  if (missingFiles.length > 0) {
    return {
      ok: false,
      message: `File yang tercantum di manifest.json tidak ditemukan di dalam .zip: ${missingFiles.join(', ')}.`,
    };
  }

  const readEntry = async (
    entry: JSZip.JSZipObject,
    label: string,
    preserveWhitespace = false,
  ): Promise<{ ok: true; text: string } | { ok: false; message: string }> => {
    const bytes = await entry.async('uint8array');
    if (bytes.byteLength > MAX_ENGINE_ENTRY_BYTES) {
      return {
        ok: false,
        message: `Berkas ${label} terlalu besar (maksimal 45 MB).`,
      };
    }
    const decoded = new TextDecoder('utf-8').decode(bytes);
    const value = preserveWhitespace ? decoded : decoded.trim();
    if (!decoded.trim()) {
      return { ok: false, message: `Berkas ${label} di dalam .zip kosong.` };
    }
    return { ok: true, text: value };
  };

  // Preserve exact engine.js contents without modifying anything
  const engineRes = await readEntry(mesinEntry!, mesinPath, true);
  if (!engineRes.ok) return engineRes;

  const contohRes = await readEntry(contohEntry!, contohPath, false);
  if (!contohRes.ok) return contohRes;

  const formatRes = await readEntry(formatEntry!, formatPath, false);
  if (!formatRes.ok) return formatRes;

  // Validate that contoh.json is parseable JSON (keep schema open for the engine itself)
  let formattedSampleJson: string;
  try {
    const parsedSample = JSON.parse(contohRes.text);
    formattedSampleJson = JSON.stringify(parsedSample, null, 2);
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `${contohPath} tidak valid: ${err.message}`
          : `${contohPath} bukan JSON yang valid.`,
    };
  }

  const widthRaw = Number(rec.lebar);
  const heightRaw = Number(rec.tinggi);
  const fpsRaw = Number(rec.fps);
  if (!Number.isFinite(widthRaw) || widthRaw < 64 || !Number.isFinite(heightRaw) || heightRaw < 64) {
    return {
      ok: false,
      message: 'manifest.json wajib mencantumkan "lebar" dan "tinggi" yang valid (>= 64).',
    };
  }
  if (!Number.isFinite(fpsRaw) || fpsRaw < 1 || fpsRaw > 120) {
    return {
      ok: false,
      message: 'manifest.json wajib mencantumkan "fps" antara 1 dan 120.',
    };
  }

  const nama =
    typeof rec.nama === 'string' && rec.nama.trim()
      ? rec.nama.trim().slice(0, 80)
      : fileName.replace(/\.zip$/i, '').replace(/[_-]+/g, ' ').trim() || 'Paket Mesin';

  const manifest: EnginePackageManifest = {
    nama,
    versi: Number.isFinite(Number(rec.versi)) ? Number(rec.versi) : 1,
    mesin: mesinPath,
    contoh: contohPath,
    format: formatPath,
    lebar: Math.round(widthRaw),
    tinggi: Math.round(heightRaw),
    fps: fpsRaw,
    api: (rec.api as unknown[]).map((v) => String(v)),
    jaringan: Boolean(rec.jaringan),
  };

  return {
    ok: true,
    pkg: {
      id: createPackageId(),
      kind: 'engine-v1',
      name: nama,
      fileName,
      manifest,
      engineJs: engineRes.text,
      sampleJson: formattedSampleJson,
      formatMd: formatRes.text,
      sizeBytes: byteLength,
      createdAt: Date.now(),
    },
  };
}

/**
 * Computes scene thumbnail sample timestamps for "Cek Visual":
 * one thumbnail per scene at 70% of each scene's duration (default 3s per scene).
 */
export function computeVisualCheckTimes(
  story: unknown,
  totalDurationSeconds: number,
  defaultSceneDuration = DEFAULT_SCENE_DURATION_SECONDS,
): VisualCheckScene[] {
  const safeTotal = Number.isFinite(totalDurationSeconds) && totalDurationSeconds > 0
    ? totalDurationSeconds
    : defaultSceneDuration;
  const safeDefault = Number.isFinite(defaultSceneDuration) && defaultSceneDuration > 0
    ? defaultSceneDuration
    : DEFAULT_SCENE_DURATION_SECONDS;

  let rawScenes: unknown[] | null = null;
  if (story && typeof story === 'object' && !Array.isArray(story)) {
    const rec = story as Record<string, unknown>;
    if (Array.isArray(rec.adegan) && rec.adegan.length > 0) {
      rawScenes = rec.adegan;
    } else if (Array.isArray(rec.shots) && rec.shots.length > 0) {
      rawScenes = rec.shots;
    } else if (Array.isArray(rec.scenes) && rec.scenes.length > 0) {
      rawScenes = rec.scenes;
    }
  }

  if (rawScenes && rawScenes.length > 0) {
    const results: VisualCheckScene[] = [];
    let cursor = 0;

    for (let i = 0; i < rawScenes.length; i++) {
      const item = rawScenes[i];
      const rec = item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : {};
      const durCandidate = Number(rec.durasi ?? rec.duration);
      const dur = Number.isFinite(durCandidate) && durCandidate > 0 ? durCandidate : safeDefault;
      const sampleTime = Math.min(Math.max(0, safeTotal - 0.001), cursor + dur * 0.7);
      const title =
        typeof rec.label === 'string' && rec.label.trim()
          ? rec.label.trim()
          : typeof rec.judul === 'string' && rec.judul.trim()
            ? rec.judul.trim()
            : `Adegan ${i + 1}`;

      results.push({
        index: i,
        label: title,
        startSeconds: cursor,
        durationSeconds: dur,
        sampleTimeSeconds: sampleTime,
      });
      cursor += dur;
    }

    return results;
  }

  // Fallback when JSON has no explicit scene list: split total duration into 3s scenes
  const count = Math.max(1, Math.ceil(safeTotal / safeDefault));
  const results: VisualCheckScene[] = [];
  for (let i = 0; i < count; i++) {
    const start = i * safeDefault;
    const dur = Math.min(safeDefault, Math.max(0.1, safeTotal - start));
    const sampleTime = Math.min(Math.max(0, safeTotal - 0.001), start + dur * 0.7);
    results.push({
      index: i,
      label: `Adegan ${i + 1}`,
      startSeconds: start,
      durationSeconds: dur,
      sampleTimeSeconds: sampleTime,
    });
  }
  return results;
}
