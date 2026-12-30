import JSZip from 'jszip';

export const MAX_SKILL_ZIP_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_SKILL_ENTRY_BYTES = 10 * 1024 * 1024; // 10 MB per file

export interface SkillPackage {
  id: string;
  name: string;
  fileName: string;
  skillMd: string;
  engineJs: string;
  sampleJson: string;
  sizeBytes: number;
  createdAt: number;
  kind?: 'sandbox' | 'prompt';
  description?: string;
}

export interface BasicSkillShot {
  durasi: number;
  [key: string]: unknown;
}

export interface BasicSkillStory {
  shots: BasicSkillShot[];
  ukuran?: [number, number];
  fps?: number;
  judul?: string;
  [key: string]: unknown;
}

export interface BasicSkillValidationError {
  message: string;
  location: string;
}

export type BasicSkillValidationResult =
  | {
      ok: true;
      story: BasicSkillStory;
      totalSeconds: number;
      width: number;
      height: number;
      fps: number;
      totalFrames: number;
    }
  | {
      ok: false;
      error: BasicSkillValidationError;
    };

export type ParseSkillZipResult =
  | { ok: true; skill: SkillPackage }
  | { ok: false; message: string };

function isSafeZipPath(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/')) return false;
  const parts = normalized.split('/');
  if (parts.some((p) => p === '..')) return false;
  return true;
}

function getBaseNameLower(entryPath: string): string {
  const parts = entryPath.replace(/\\/g, '/').split('/').filter(Boolean);
  return (parts[parts.length - 1] ?? '').toLowerCase();
}

function getEntryDepth(entryPath: string): number {
  return entryPath.replace(/\\/g, '/').split('/').filter(Boolean).length;
}

/**
 * Parses standard Claude Skill YAML frontmatter (--- name: / description: ---).
 */
export function parseSkillFrontmatter(markdown: string): {
  name?: string;
  description?: string;
  body: string;
} {
  const match = markdown.match(/^\s*---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { body: markdown.trim() };
  }
  const yamlBlock = match[1] ?? '';
  const body = (match[2] ?? '').trim();

  const extractField = (fieldName: string): string | undefined => {
    const regex = new RegExp(`^${fieldName}\\s*:\\s*(.+)$`, 'im');
    const fieldMatch = yamlBlock.match(regex);
    if (!fieldMatch?.[1]) return undefined;
    const raw = fieldMatch[1].trim();
    if (
      (raw.startsWith('"') && raw.endsWith('"')) ||
      (raw.startsWith("'") && raw.endsWith("'"))
    ) {
      return raw.slice(1, -1).trim() || undefined;
    }
    return raw || undefined;
  };

  return {
    name: extractField('name'),
    description: extractField('description'),
    body: body || markdown.trim(),
  };
}

function deriveSkillName(fileName: string, skillMd: string): string {
  const frontmatter = parseSkillFrontmatter(skillMd);
  if (frontmatter.name) {
    return frontmatter.name.slice(0, 60);
  }
  const headingMatch = skillMd.match(/^#\s+(.+)$/m);
  if (headingMatch && headingMatch[1]?.trim()) {
    return headingMatch[1].trim().slice(0, 60);
  }
  const base = fileName
    .replace(/\.(zip|skill|md)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return base ? base.slice(0, 60) : 'Skill Kustom';
}

function createSkillId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `skill-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Validates JSON for custom skill engines using the basic rule:
 * valid JSON object, non-empty "shots" array, and total durasi > 0.
 */
export function validateBasicSkillStory(rawText: string): BasicSkillValidationResult {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return {
      ok: false,
      error: {
        message: 'Isi JSON masih kosong.',
        location: 'JSON',
      },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      error: {
        message:
          err instanceof Error
            ? `Format JSON tidak sah: ${err.message}`
            : 'Format JSON tidak sah.',
        location: 'Sintaks JSON',
      },
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      error: {
        message: 'Akar JSON harus berupa objek { ... }.',
        location: 'Akar JSON',
      },
    };
  }

  const rec = parsed as Record<string, unknown>;
  if (!Array.isArray(rec.shots) || rec.shots.length === 0) {
    return {
      ok: false,
      error: {
        message: 'Field "shots" wajib berupa array yang tidak kosong.',
        location: 'shots',
      },
    };
  }

  let totalSeconds = 0;
  for (let i = 0; i < rec.shots.length; i++) {
    const shot = rec.shots[i];
    if (typeof shot !== 'object' || shot === null || Array.isArray(shot)) {
      return {
        ok: false,
        error: {
          message: `Elemen shots[${i}] harus berupa objek.`,
          location: `shots[${i}]`,
        },
      };
    }
    const d = Number((shot as Record<string, unknown>).durasi);
    if (Number.isFinite(d) && d > 0) {
      totalSeconds += d;
    }
  }

  if (totalSeconds <= 0) {
    return {
      ok: false,
      error: {
        message: 'Jumlah "durasi" semua shot harus lebih dari 0 detik.',
        location: 'shots[*].durasi',
      },
    };
  }

  const rawUkuran = rec.ukuran;
  let width = 720;
  let height = 1280;
  if (
    Array.isArray(rawUkuran) &&
    rawUkuran.length === 2 &&
    Number.isFinite(Number(rawUkuran[0])) &&
    Number.isFinite(Number(rawUkuran[1])) &&
    Number(rawUkuran[0]) >= 64 &&
    Number(rawUkuran[1]) >= 64
  ) {
    width = Math.round(Number(rawUkuran[0]));
    height = Math.round(Number(rawUkuran[1]));
  }

  const rawFps = Number(rec.fps);
  const fps =
    Number.isFinite(rawFps) && rawFps >= 1 && rawFps <= 120 ? rawFps : 24;

  const totalFrames = Math.max(1, Math.round(totalSeconds * fps));

  return {
    ok: true,
    story: rec as BasicSkillStory,
    totalSeconds,
    width,
    height,
    fps,
    totalFrames,
  };
}

/**
 * Safely parses a skill .zip buffer containing SKILL.md, engine.js, and contoh.json.
 * Accepts files at the zip root or inside a single top-level folder.
 */
export async function parseSkillZipBuffer(
  data: ArrayBuffer | Uint8Array,
  fileName: string,
): Promise<ParseSkillZipResult> {
  const byteLength = data instanceof Uint8Array ? data.byteLength : data.byteLength;
  if (byteLength === 0) {
    return { ok: false, message: 'File .zip kosong.' };
  }
  if (byteLength > MAX_SKILL_ZIP_BYTES) {
    return {
      ok: false,
      message: 'Ukuran file .zip terlalu besar (maksimal 15 MB).',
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

  const candidates = {
    skillMd: null as JSZip.JSZipObject | null,
    engineJs: null as JSZip.JSZipObject | null,
    sampleJson: null as JSZip.JSZipObject | null,
  };

  const entries = Object.values(zip.files);
  for (const entry of entries) {
    const rawOriginalName = (entry as JSZip.JSZipObject & { unsafeOriginalName?: string }).unsafeOriginalName;
    if (!isSafeZipPath(entry.name) || (rawOriginalName && !isSafeZipPath(rawOriginalName))) {
      return {
        ok: false,
        message: 'Arsip .zip berisi path file yang tidak aman.',
      };
    }
    if (entry.dir) continue;
    const lowerParts = entry.name.toLowerCase().split('/');
    if (lowerParts.includes('__macosx')) continue;
    // Only accept root (depth 1) or single nested folder (depth 2)
    const depth = getEntryDepth(entry.name);
    if (depth > 2) continue;

    const base = getBaseNameLower(entry.name);
    if (base === 'skill.md' && (!candidates.skillMd || depth < getEntryDepth(candidates.skillMd.name))) {
      candidates.skillMd = entry;
    } else if (base === 'engine.js' && (!candidates.engineJs || depth < getEntryDepth(candidates.engineJs.name))) {
      candidates.engineJs = entry;
    } else if (base === 'contoh.json' && (!candidates.sampleJson || depth < getEntryDepth(candidates.sampleJson.name))) {
      candidates.sampleJson = entry;
    }
  }

  const missing: string[] = [];
  if (!candidates.skillMd) missing.push('SKILL.md');
  if (!candidates.engineJs) missing.push('engine.js');
  if (!candidates.sampleJson) missing.push('contoh.json');

  if (missing.length > 0) {
    return {
      ok: false,
      message: `File wajib tidak ditemukan di dalam .zip: ${missing.join(', ')}.`,
    };
  }

  const readEntrySafe = async (
    entry: JSZip.JSZipObject,
    label: string,
  ): Promise<{ ok: true; text: string } | { ok: false; message: string }> => {
    const bytes = await entry.async('uint8array');
    if (bytes.byteLength > MAX_SKILL_ENTRY_BYTES) {
      return {
        ok: false,
        message: `Berkas ${label} terlalu besar (maksimal 10 MB).`,
      };
    }
    const text = new TextDecoder('utf-8').decode(bytes).trim();
    if (!text) {
      return { ok: false, message: `Berkas ${label} di dalam .zip kosong.` };
    }
    return { ok: true, text };
  };

  const skillMdRes = await readEntrySafe(candidates.skillMd!, 'SKILL.md');
  if (!skillMdRes.ok) return skillMdRes;

  const engineJsRes = await readEntrySafe(candidates.engineJs!, 'engine.js');
  if (!engineJsRes.ok) return engineJsRes;

  const sampleJsonRes = await readEntrySafe(candidates.sampleJson!, 'contoh.json');
  if (!sampleJsonRes.ok) return sampleJsonRes;

  const sampleCheck = validateBasicSkillStory(sampleJsonRes.text);
  if (!sampleCheck.ok) {
    return {
      ok: false,
      message: `contoh.json tidak valid (${sampleCheck.error.location}): ${sampleCheck.error.message}`,
    };
  }

  return {
    ok: true,
    skill: {
      id: createSkillId(),
      name: deriveSkillName(fileName, skillMdRes.text),
      fileName,
      skillMd: skillMdRes.text,
      engineJs: engineJsRes.text,
      sampleJson: JSON.stringify(sampleCheck.story, null, 2),
      sizeBytes: byteLength,
      createdAt: Date.now(),
    },
  };
}

/**
 * Exports a SkillPackage back into a standard .zip containing SKILL.md,
 * engine.js, and contoh.json so users can reuse or share generated skills.
 */
export async function exportSkillToZipBlob(skill: SkillPackage): Promise<Blob> {
  const zip = new JSZip();
  zip.file('SKILL.md', skill.skillMd);
  if (skill.engineJs) {
    zip.file('engine.js', skill.engineJs);
  }
  if (skill.sampleJson) {
    zip.file('contoh.json', skill.sampleJson);
  }
  return zip.generateAsync({ type: 'blob' });
}

const DEFAULT_CLAUDE_SAMPLE_STORY = (title: string): string =>
  JSON.stringify(
    {
      judul: title || 'Cerita Skill Claude',
      ukuran: [720, 1280],
      fps: 24,
      shots: [{ durasi: 3 }, { durasi: 3 }],
    },
    null,
    2,
  );

/**
 * Parses a standalone Claude Skill markdown file (SKILL.md / *.md) into a prompt-only SkillPackage.
 */
export function parseClaudeSkillMarkdown(
  rawText: string,
  fileName: string,
): ParseSkillZipResult {
  const text = rawText.trim();
  if (!text) {
    return { ok: false, message: 'Isi file SKILL.md kosong.' };
  }
  const sizeBytes = new TextEncoder().encode(text).byteLength;
  if (sizeBytes > MAX_SKILL_ENTRY_BYTES) {
    return { ok: false, message: 'Ukuran file SKILL.md terlalu besar (maksimal 10 MB).' };
  }
  const fm = parseSkillFrontmatter(text);
  const name = deriveSkillName(fileName, text);

  return {
    ok: true,
    skill: {
      id: createSkillId(),
      name,
      fileName,
      skillMd: text,
      engineJs: '',
      sampleJson: '',
      sizeBytes,
      createdAt: Date.now(),
      kind: 'prompt',
      description: fm.description,
    },
  };
}

/**
 * Flexible parser for Claude Skill packages (.zip / .skill).
 * Supports:
 * - Full Claude Skill with SKILL.md + engine.js (root or scripts/src/assets, depth <= 3)
 *   + optional contoh.json / example.json / sample.json / demo.json
 * - Prompt-only Claude Skill with SKILL.md (+ optional references/*.md), running on built-in WebGL2 engine
 */
export async function parseClaudeSkillZipBuffer(
  data: ArrayBuffer | Uint8Array,
  fileName: string,
): Promise<ParseSkillZipResult> {
  const byteLength = data.byteLength;
  if (byteLength === 0) {
    return { ok: false, message: 'File paket kosong.' };
  }
  if (byteLength > MAX_SKILL_ZIP_BYTES) {
    return {
      ok: false,
      message: 'Ukuran file terlalu besar (maksimal 15 MB).',
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    return {
      ok: false,
      message: 'File tidak bisa dibaca sebagai arsip .zip / .skill yang valid.',
    };
  }

  let skillMdEntry: JSZip.JSZipObject | null = null;
  let skillMdDepth = Infinity;
  let engineJsEntry: JSZip.JSZipObject | null = null;
  let engineJsDepth = Infinity;
  let sampleJsonEntry: JSZip.JSZipObject | null = null;
  let sampleJsonDepth = Infinity;
  const referenceEntries: JSZip.JSZipObject[] = [];

  const sampleNames = new Set(['contoh.json', 'example.json', 'sample.json', 'demo.json']);

  for (const entry of Object.values(zip.files)) {
    const rawOriginalName = (entry as JSZip.JSZipObject & { unsafeOriginalName?: string })
      .unsafeOriginalName;
    if (!isSafeZipPath(entry.name) || (rawOriginalName && !isSafeZipPath(rawOriginalName))) {
      return {
        ok: false,
        message: 'Arsip berisi path file yang tidak aman.',
      };
    }
    if (entry.dir) continue;
    const norm = entry.name.replace(/\\/g, '/');
    const lowerParts = norm.toLowerCase().split('/').filter(Boolean);
    if (lowerParts.includes('__macosx')) continue;

    const depth = lowerParts.length;
    if (depth > 3) continue;

    const base = lowerParts[lowerParts.length - 1] ?? '';

    if (base === 'skill.md' && depth < skillMdDepth) {
      skillMdEntry = entry;
      skillMdDepth = depth;
    } else if (
      base === 'engine.js' &&
      (depth < engineJsDepth || (depth === engineJsDepth && !engineJsEntry))
    ) {
      engineJsEntry = entry;
      engineJsDepth = depth;
    } else if (sampleNames.has(base) && depth < sampleJsonDepth) {
      sampleJsonEntry = entry;
      sampleJsonDepth = depth;
    } else if (lowerParts.includes('references') && base.endsWith('.md')) {
      referenceEntries.push(entry);
    }
  }

  if (!skillMdEntry) {
    return {
      ok: false,
      message: 'File wajib SKILL.md tidak ditemukan di dalam paket Claude Skill (.zip / .skill).',
    };
  }

  const readTextSafe = async (
    entry: JSZip.JSZipObject,
    label: string,
  ): Promise<{ ok: true; text: string } | { ok: false; message: string }> => {
    const bytes = await entry.async('uint8array');
    if (bytes.byteLength > MAX_SKILL_ENTRY_BYTES) {
      return {
        ok: false,
        message: `Berkas ${label} terlalu besar (maksimal 10 MB).`,
      };
    }
    const text = new TextDecoder('utf-8').decode(bytes).trim();
    if (!text) {
      return { ok: false, message: `Berkas ${label} kosong.` };
    }
    return { ok: true, text };
  };

  const mdRes = await readTextSafe(skillMdEntry, 'SKILL.md');
  if (!mdRes.ok) return mdRes;

  let combinedMd = mdRes.text;
  let refBudget = 40_000;
  for (const refEntry of referenceEntries.slice(0, 6)) {
    if (refBudget <= 0) break;
    try {
      const refText = (await refEntry.async('text')).trim();
      if (!refText) continue;
      const chunk = refText.slice(0, refBudget);
      refBudget -= chunk.length;
      combinedMd += `\n\n---\n### Referensi: ${refEntry.name}\n\n${chunk}`;
    } catch {
      // Ignore unreadable auxiliary reference files
    }
  }

  const fm = parseSkillFrontmatter(mdRes.text);
  const name = deriveSkillName(fileName, mdRes.text);

  // Prompt-only Claude Skill (no engine.js): runs seamlessly alongside built-in WebGL2 engine
  if (!engineJsEntry) {
    return {
      ok: true,
      skill: {
        id: createSkillId(),
        name,
        fileName,
        skillMd: combinedMd,
        engineJs: '',
        sampleJson: '',
        sizeBytes: byteLength,
        createdAt: Date.now(),
        kind: 'prompt',
        description: fm.description,
      },
    };
  }

  const engineRes = await readTextSafe(engineJsEntry, 'engine.js');
  if (!engineRes.ok) return engineRes;

  let finalSampleJson = DEFAULT_CLAUDE_SAMPLE_STORY(name);
  if (sampleJsonEntry) {
    const sampleRes = await readTextSafe(sampleJsonEntry, sampleJsonEntry.name);
    if (!sampleRes.ok) return sampleRes;
    const sampleCheck = validateBasicSkillStory(sampleRes.text);
    if (!sampleCheck.ok) {
      return {
        ok: false,
        message: `${sampleJsonEntry.name} tidak valid (${sampleCheck.error.location}): ${sampleCheck.error.message}`,
      };
    }
    finalSampleJson = JSON.stringify(sampleCheck.story, null, 2);
  }

  return {
    ok: true,
    skill: {
      id: createSkillId(),
      name,
      fileName,
      skillMd: combinedMd,
      engineJs: engineRes.text,
      sampleJson: finalSampleJson,
      sizeBytes: byteLength,
      createdAt: Date.now(),
      kind: 'sandbox',
      description: fm.description,
    },
  };
}


