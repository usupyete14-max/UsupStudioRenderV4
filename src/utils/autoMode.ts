import {
  AI_GENERATE_ENDPOINT,
  buildUserKeyHeaders,
  DEFAULT_AI_PROVIDER,
  DEFAULT_GEMINI_MODEL,
  extractJsonText,
  formatApiError,
  summarizeFallbackTrail,
  type AiProviderId,
  type FallbackTrailItem,
  type UserApiKeyMap,
} from './geminiStory';
import {
  validateBasicSkillStory,
  type BasicSkillStory,
  type SkillPackage,
} from './skillPackage';
import type { CapturedShotFrame } from './frameCapture';
import {
  dispatchStaticAiEndpoint,
  hasAnyUserApiKey,
  isStaticBackendDetected,
  isStaticHostResponse,
  markStaticBackendDetected,
} from './browserAiClient';

export const AI_AUTO_STUDY_ENDPOINT = '/api/ai/auto/study';
export const AI_AUTO_CREATE_SKILL_ENDPOINT = '/api/ai/auto/create-skill';
export const AI_AUTO_REVIEW_ENDPOINT = '/api/ai/auto/review';
export const AI_AUTO_REVISE_ENDPOINT = '/api/ai/auto/revise';

export const MAX_AUTO_REVIEW_ROUNDS = 3;
export const MAX_AUTO_JSON_REPAIRS = 3;

export type AutoStepKey =
  | 'study'
  | 'skill'
  | 'json'
  | 'review'
  | 'preview';

export type AutoStepStatus = 'pending' | 'active' | 'done' | 'skipped' | 'error';

export interface AutoStepState {
  key: AutoStepKey;
  number: number;
  label: string;
  status: AutoStepStatus;
  detail?: string;
}

export interface AutoCharacter {
  id: string;
  nama: string;
  peran?: string;
  ciri_tetap: string;
}

export interface AutoLocation {
  id: string;
  nama: string;
  deskripsi: string;
}

export interface AutoProp {
  id: string;
  nama: string;
  deskripsi: string;
}

export interface AutoScenePlan {
  nomor: number;
  durasi: number;
  tempat: string;
  tokoh: string[];
  benda: string[];
  kamera: string;
  aksi: string;
  dialog: string[];
}

export interface AutoVisualStyle {
  nama: string;
  palet: string[];
  pencahayaan: string;
  efek: string;
}

export interface AutoStudyResult {
  judul: string;
  ringkasan: string;
  suasana: string;
  gaya_visual: AutoVisualStyle;
  tokoh: AutoCharacter[];
  tempat: AutoLocation[];
  benda: AutoProp[];
  adegan: AutoScenePlan[];
}

export interface AutoSkillDraft {
  name: string;
  skillMd: string;
  engineJs: string;
  sampleJson: string;
}

export interface AutoReviewChange {
  round: number;
  shot: number;
  masalah: string;
  tindakan: string;
}

export interface AutoPipelineProgress {
  activeStep: AutoStepKey;
  steps: AutoStepState[];
  message: string;
  reviewRound?: number;
  maxReviewRounds?: number;
}

export type AutoPipelineResult =
  | {
      ok: true;
      study: AutoStudyResult;
      studyJson: string;
      skill: SkillPackage;
      reusedExistingSkill: boolean;
      story: BasicSkillStory;
      storyJson: string;
      reviewRounds: number;
      reviewSummary: string | null;
      reviewChanges: AutoReviewChange[];
      reviewSkippedReason: string | null;
      fallbackNote: string | null;
    }
  | {
      ok: false;
      reason: 'api' | 'validation' | 'aborted';
      failedStep: AutoStepKey;
      message: string;
    };

export type AutoRevisionResult =
  | {
      ok: true;
      summary: string;
      story: BasicSkillStory;
      storyJson: string;
      engineJs: string;
      engineUpdated: boolean;
      fallbackNote: string | null;
    }
  | {
      ok: false;
      reason: 'api' | 'validation' | 'aborted';
      message: string;
    };

export function createInitialAutoSteps(reusingSkill = false): AutoStepState[] {
  return [
    {
      key: 'study',
      number: 1,
      label: 'Pelajari naskah',
      status: 'pending',
      detail: 'Tokoh, ciri tetap, tempat, benda, suasana & rencana adegan',
    },
    {
      key: 'skill',
      number: 2,
      label: reusingSkill ? 'Pakai ulang skill' : 'Buat skill khusus',
      status: 'pending',
      detail: reusingSkill
        ? 'Mempertahankan konsistensi tokoh & tempat dari skill sebelumnya'
        : 'Membuat SKILL.md, engine.js, contoh.json dari contoh "bebas"',
    },
    {
      key: 'json',
      number: 3,
      label: 'Buat JSON cerita',
      status: 'pending',
      detail: 'Menyusun seluruh adegan memakai skill aktif',
    },
    {
      key: 'review',
      number: 4,
      label: 'Cek visual di sandbox',
      status: 'pending',
      detail: `Render 1 gambar per adegan & perbaiki (maks ${MAX_AUTO_REVIEW_ROUNDS} putaran)`,
    },
    {
      key: 'preview',
      number: 5,
      label: 'Pratinjau siap',
      status: 'pending',
      detail: 'Revisi kalimat biasa, simpan skill, atau render MP4',
    },
  ];
}

export function slugifySkillName(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return clean || 'skill_otomatis';
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `auto-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Validates that generated engine.js parses without syntax errors and defines
 * the required siapkan(cerita, fonts) and gambar(t) entry points without forbidden network APIs.
 */
export function validateEngineJsContract(
  engineJs: string,
): { ok: true } | { ok: false; message: string } {
  if (typeof engineJs !== 'string' || !engineJs.trim()) {
    return { ok: false, message: 'Kode engine.js kosong.' };
  }
  const hasSiapkan =
    /\bfunction\s+siapkan\s*\(/.test(engineJs) ||
    /\b(?:window|globalThis)\s*\.\s*siapkan\s*=/.test(engineJs) ||
    /\b(?:const|let|var)\s+siapkan\s*=\s*(?:async\s+)?(?:function\b|\()/.test(engineJs);
  if (!hasSiapkan) {
    return {
      ok: false,
      message: 'engine.js harus mendefinisikan fungsi siapkan(cerita, fonts).',
    };
  }
  const hasGambar =
    /\bfunction\s+gambar\s*\(/.test(engineJs) ||
    /\b(?:window|globalThis)\s*\.\s*gambar\s*=/.test(engineJs) ||
    /\b(?:const|let|var)\s+gambar\s*=\s*(?:async\s+)?(?:function\b|\()/.test(engineJs);
  if (!hasGambar) {
    return {
      ok: false,
      message: 'engine.js harus mendefinisikan fungsi gambar(t).',
    };
  }
  if (/\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/.test(engineJs)) {
    return {
      ok: false,
      message: 'engine.js dilarang memanggil API jaringan (fetch/XHR/WebSocket).',
    };
  }
  if (/<\/script/i.test(engineJs)) {
    return {
      ok: false,
      message: 'engine.js tidak boleh berisi tag penutup script.',
    };
  }
  try {
    // Parse syntax only without executing untrusted code
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    new Function(engineJs);
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Sintaks engine.js tidak valid: ${err.message}`
          : 'Sintaks engine.js tidak valid.',
    };
  }
  return { ok: true };
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

export function parseAutoStudyResponse(
  rawText: string,
): { ok: true; study: AutoStudyResult; studyJson: string } | { ok: false; message: string } {
  const cleaned = extractJsonText(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, message: 'Hasil studi naskah bukan JSON yang valid.' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, message: 'Hasil studi naskah harus berupa objek JSON.' };
  }
  const rec = parsed as Record<string, unknown>;

  const rawTokoh = Array.isArray(rec.tokoh) ? rec.tokoh : [];
  const tokoh: AutoCharacter[] = rawTokoh
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, idx) => ({
      id: asString(item.id, `tokoh_${idx + 1}`),
      nama: asString(item.nama, `Tokoh ${idx + 1}`),
      peran: asString(item.peran) || undefined,
      ciri_tetap: asString(item.ciri_tetap, 'Penampilan konsisten di semua adegan'),
    }));

  const rawTempat = Array.isArray(rec.tempat) ? rec.tempat : [];
  const tempat: AutoLocation[] = rawTempat
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, idx) => ({
      id: asString(item.id, `tempat_${idx + 1}`),
      nama: asString(item.nama, `Lokasi ${idx + 1}`),
      deskripsi: asString(item.deskripsi, 'Latar sesuai naskah'),
    }));

  const rawBenda = Array.isArray(rec.benda) ? rec.benda : [];
  const benda: AutoProp[] = rawBenda
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, idx) => ({
      id: asString(item.id, `benda_${idx + 1}`),
      nama: asString(item.nama, `Benda ${idx + 1}`),
      deskripsi: asString(item.deskripsi, 'Benda pendukung cerita'),
    }));

  const rawAdegan = Array.isArray(rec.adegan) ? rec.adegan : [];
  const adegan: AutoScenePlan[] = rawAdegan
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, idx) => {
      const dur = Number(item.durasi);
      return {
        nomor: typeof item.nomor === 'number' && Number.isFinite(item.nomor) ? item.nomor : idx + 1,
        durasi: Number.isFinite(dur) && dur > 0 ? dur : 3,
        tempat: asString(item.tempat, tempat[0]?.id ?? 'utama'),
        tokoh: Array.isArray(item.tokoh)
          ? item.tokoh.filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
          : [],
        benda: Array.isArray(item.benda)
          ? item.benda.filter((b): b is string => typeof b === 'string' && Boolean(b.trim()))
          : [],
        kamera: asString(item.kamera, 'lebar'),
        aksi: asString(item.aksi, 'Adegan cerita berlangsung'),
        dialog: Array.isArray(item.dialog)
          ? item.dialog.filter((d): d is string => typeof d === 'string' && Boolean(d.trim()))
          : [],
      };
    });

  if (adegan.length === 0) {
    return { ok: false, message: 'Rencana adegan dari tahap 1 masih kosong.' };
  }

  const rawStyle =
    typeof rec.gaya_visual === 'object' && rec.gaya_visual !== null
      ? (rec.gaya_visual as Record<string, unknown>)
      : {};
  const palet = Array.isArray(rawStyle.palet)
    ? rawStyle.palet.filter((c): c is string => typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim()))
    : [];

  const study: AutoStudyResult = {
    judul: asString(rec.judul, 'Cerita Otomatis'),
    ringkasan: asString(rec.ringkasan, 'Rencana cerita disusun otomatis dari naskah.'),
    suasana: asString(rec.suasana, 'Sinematik hangat'),
    gaya_visual: {
      nama: asString(rawStyle.nama, 'Ilustrasi 2D berlapis'),
      palet: palet.length > 0 ? palet : ['#1d3557', '#f4a261', '#2a9d8f', '#e76f51', '#ffd23f'],
      pencahayaan: asString(rawStyle.pencahayaan, 'Pencahayaan lembut dengan kontras tokoh jelas'),
      efek: asString(rawStyle.efek, 'Atmosfer ringan'),
    },
    tokoh,
    tempat,
    benda,
    adegan,
  };

  return { ok: true, study, studyJson: JSON.stringify(study, null, 2) };
}

export function parseAutoSkillResponse(
  rawText: string,
): { ok: true; draft: AutoSkillDraft } | { ok: false; message: string } {
  const cleaned = extractJsonText(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, message: 'Respons pembuatan skill bukan JSON yang valid.' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, message: 'Respons pembuatan skill harus berupa objek JSON.' };
  }
  const rec = parsed as Record<string, unknown>;
  const name = asString(rec.nama, 'Skill Cerita Otomatis').slice(0, 60);
  const skillMd = asString(rec.skillMd);
  const engineJs = typeof rec.engineJs === 'string' ? rec.engineJs.trim() : '';

  if (!skillMd) {
    return { ok: false, message: 'SKILL.md dari hasil AI kosong.' };
  }
  const engineCheck = validateEngineJsContract(engineJs);
  if (!engineCheck.ok) {
    return { ok: false, message: engineCheck.message };
  }

  let sampleRaw = '';
  if (typeof rec.sampleJson === 'string') {
    sampleRaw = rec.sampleJson;
  } else if (typeof rec.sampleJson === 'object' && rec.sampleJson !== null) {
    sampleRaw = JSON.stringify(rec.sampleJson, null, 2);
  }
  const sampleCheck = validateBasicSkillStory(sampleRaw);
  if (!sampleCheck.ok) {
    return {
      ok: false,
      message: `contoh.json tidak valid (${sampleCheck.error.location}): ${sampleCheck.error.message}`,
    };
  }

  return {
    ok: true,
    draft: {
      name,
      skillMd,
      engineJs,
      sampleJson: JSON.stringify(sampleCheck.story, null, 2),
    },
  };
}

export function buildSkillPackageFromAuto(draft: AutoSkillDraft): SkillPackage {
  const totalBytes = new TextEncoder().encode(
    draft.skillMd + draft.engineJs + draft.sampleJson,
  ).byteLength;
  return {
    id: createId(),
    name: draft.name,
    fileName: `${slugifySkillName(draft.name)}.zip`,
    skillMd: draft.skillMd,
    engineJs: draft.engineJs,
    sampleJson: draft.sampleJson,
    sizeBytes: totalBytes,
    createdAt: Date.now(),
  };
}

export function parseAutoReviewResponse(
  rawText: string,
  previousStory: BasicSkillStory,
  previousEngineJs: string,
): {
  ok: true;
  needsFix: boolean;
  summary: string;
  changes: Array<{ shot: number; masalah: string; tindakan: string }>;
  story: BasicSkillStory;
  storyJson: string;
  engineJs: string;
  engineUpdated: boolean;
  warning?: string;
} | { ok: false; message: string } {
  const cleaned = extractJsonText(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, message: 'Respons pemeriksaan visual sandbox bukan JSON valid.' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, message: 'Respons pemeriksaan visual harus berupa objek JSON.' };
  }
  const rec = parsed as Record<string, unknown>;
  const rawChanges = Array.isArray(rec.perubahan) ? rec.perubahan : [];
  const changes: Array<{ shot: number; masalah: string; tindakan: string }> = [];
  for (const item of rawChanges) {
    if (typeof item !== 'object' || item === null) continue;
    const c = item as Record<string, unknown>;
    changes.push({
      shot: typeof c.shot === 'number' && Number.isFinite(c.shot) ? Math.max(1, Math.round(c.shot)) : 1,
      masalah: asString(c.masalah, 'perbaikan visual'),
      tindakan: asString(c.tindakan, 'Menyesuaikan adegan atau tampilan.'),
    });
  }

  let nextStory = previousStory;
  let nextStoryJson = JSON.stringify(previousStory, null, 2);
  let warning: string | undefined;

  if (rec.story !== undefined && rec.story !== null) {
    const rawStory = typeof rec.story === 'string' ? rec.story : JSON.stringify(rec.story, null, 2);
    const check = validateBasicSkillStory(rawStory);
    if (check.ok) {
      nextStory = check.story;
      nextStoryJson = JSON.stringify(check.story, null, 2);
    } else {
      warning = `JSON hasil perbaikan visual diabaikan (${check.error.message}).`;
    }
  }

  let nextEngineJs = previousEngineJs;
  let engineUpdated = false;
  if (typeof rec.engineJs === 'string' && rec.engineJs.trim().length > 0) {
    const candidate = rec.engineJs.trim();
    if (candidate !== previousEngineJs.trim()) {
      const check = validateEngineJsContract(candidate);
      if (check.ok) {
        nextEngineJs = candidate;
        engineUpdated = true;
      } else {
        warning = `${warning ? `${warning} ` : ''}Perbaikan engine.js diabaikan (${check.message}).`;
      }
    }
  }

  const needsFix = Boolean(rec.perlu_perbaikan) || changes.length > 0 || engineUpdated;
  const summary = asString(
    rec.ringkasan,
    needsFix
      ? 'Perbaikan diterapkan berdasarkan hasil tangkapan layar sandbox.'
      : 'Semua adegan sandbox sudah sesuai naskah dan terbaca jelas.',
  );

  return {
    ok: true,
    needsFix,
    summary,
    changes,
    story: nextStory,
    storyJson: nextStoryJson,
    engineJs: nextEngineJs,
    engineUpdated,
    warning,
  };
}

export function parseAutoRevisionResponse(
  rawText: string,
  previousEngineJs: string,
): {
  ok: true;
  summary: string;
  story: BasicSkillStory;
  storyJson: string;
  engineJs: string;
  engineUpdated: boolean;
} | { ok: false; message: string } {
  const cleaned = extractJsonText(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, message: 'Respons revisi bukan JSON yang valid.' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, message: 'Respons revisi harus berupa objek JSON.' };
  }
  const rec = parsed as Record<string, unknown>;
  const rawStory =
    typeof rec.story === 'string'
      ? rec.story
      : typeof rec.story === 'object' && rec.story !== null
        ? JSON.stringify(rec.story, null, 2)
        : '';
  const storyCheck = validateBasicSkillStory(rawStory);
  if (!storyCheck.ok) {
    return {
      ok: false,
      message: `JSON cerita hasil revisi tidak valid: ${storyCheck.error.message}`,
    };
  }

  let nextEngineJs = previousEngineJs;
  let engineUpdated = false;
  const wantsEngine = Boolean(rec.ubahEngine);
  if (typeof rec.engineJs === 'string' && rec.engineJs.trim()) {
    const candidate = rec.engineJs.trim();
    if (wantsEngine || candidate !== previousEngineJs.trim()) {
      const engCheck = validateEngineJsContract(candidate);
      if (!engCheck.ok) {
        return { ok: false, message: `engine.js hasil revisi tidak valid: ${engCheck.message}` };
      }
      nextEngineJs = candidate;
      engineUpdated = true;
    }
  }

  return {
    ok: true,
    summary: asString(rec.ringkasan, 'Revisi telah diterapkan pada video.'),
    story: storyCheck.story,
    storyJson: JSON.stringify(storyCheck.story, null, 2),
    engineJs: nextEngineJs,
    engineUpdated,
  };
}

interface ServerAiPayload {
  text?: string;
  providerUsed?: AiProviderId;
  providerLabel?: string;
  modelUsed?: string;
  fallbackTrail?: FallbackTrailItem[];
}

async function postAutoJson(
  endpoint: string,
  body: Record<string, unknown>,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  userApiKeys?: UserApiKeyMap,
): Promise<{ ok: true; payload: ServerAiPayload } | { ok: false; aborted: boolean; message: string }> {
  // On static hosts (e.g. GitHub Pages) detected earlier, call the AI provider directly from the browser.
  if (isStaticBackendDetected() && hasAnyUserApiKey(userApiKeys)) {
    return dispatchStaticAiEndpoint(endpoint, body, userApiKeys, fetchImpl, signal);
  }

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildUserKeyHeaders(userApiKeys),
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      return { ok: false, aborted: true, message: 'Proses mode Otomatis dibatalkan.' };
    }
    return {
      ok: false,
      aborted: false,
      message:
        err instanceof Error
          ? `Gagal menghubungi server: ${err.message}`
          : 'Gagal menghubungi server.',
    };
  }

  const contentType = response.headers?.get?.('content-type') ?? '';
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    if (isStaticHostResponse(response.status, contentType, text)) {
      markStaticBackendDetected();
      return dispatchStaticAiEndpoint(endpoint, body, userApiKeys, fetchImpl, signal);
    }
    return { ok: false, aborted: false, message: formatApiError(response.status, text) };
  }

  const rawText = await response.text().catch(() => '');
  if (isStaticHostResponse(response.status, contentType, rawText)) {
    markStaticBackendDetected();
    return dispatchStaticAiEndpoint(endpoint, body, userApiKeys, fetchImpl, signal);
  }

  try {
    const payload = JSON.parse(rawText) as ServerAiPayload;
    return { ok: true, payload };
  } catch {
    return { ok: false, aborted: false, message: 'Respons server tidak valid.' };
  }
}

export interface RunAutoPipelineOptions {
  script: string;
  reuseSkill?: SkillPackage | null;
  provider?: AiProviderId;
  model?: string;
  userApiKeys?: UserApiKeyMap;
  maxReviewRounds?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onProgress?: (progress: AutoPipelineProgress) => void;
  captureFrames?: (args: {
    engineJs: string;
    story: BasicSkillStory;
    signal?: AbortSignal;
  }) => Promise<CapturedShotFrame[]>;
}

/**
 * Orchestrates the 5-stage Otomatis pipeline:
 * 1. Study script (characters with fixed traits, locations, props, mood, visual style, shot plan)
 * 2. Create custom skill tailored to the story (or reuse existing skill for "Bagian 2")
 * 3. Generate complete JSON using the skill (with up to 3 repair attempts)
 * 4. Render 1 image per shot in isolated sandbox iframe & ask Gemini to inspect/fix (max 3 rounds)
 * 5. Return ready package + story for preview, natural-language revision, save, or MP4 render
 */
export async function runAutoModePipeline(
  options: RunAutoPipelineOptions,
): Promise<AutoPipelineResult> {
  const {
    script,
    reuseSkill = null,
    provider = DEFAULT_AI_PROVIDER,
    model = DEFAULT_GEMINI_MODEL,
    userApiKeys,
    maxReviewRounds = MAX_AUTO_REVIEW_ROUNDS,
    signal,
    fetchImpl = fetch,
    onProgress,
    captureFrames,
  } = options;

  const trimmedScript = script.trim();
  if (!trimmedScript) {
    return {
      ok: false,
      reason: 'api',
      failedStep: 'study',
      message: 'Kotak Naskah masih kosong. Tempel naskah cerita terlebih dahulu.',
    };
  }

  const cleanModel = model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL;
  const steps = createInitialAutoSteps(Boolean(reuseSkill));
  let fallbackNote: string | null = null;

  const emit = (activeStep: AutoStepKey, message: string, reviewRound?: number) => {
    onProgress?.({
      activeStep,
      steps: steps.map((s) => ({ ...s })),
      message,
      reviewRound,
      maxReviewRounds,
    });
  };
  const setStep = (key: AutoStepKey, status: AutoStepStatus, detail?: string) => {
    const target = steps.find((s) => s.key === key);
    if (target) {
      target.status = status;
      if (detail !== undefined) target.detail = detail;
    }
  };
  const trackFallback = (payload: ServerAiPayload) => {
    const note = summarizeFallbackTrail(
      payload.fallbackTrail,
      payload.providerLabel ?? payload.providerUsed,
      payload.modelUsed,
    );
    if (note && !fallbackNote) fallbackNote = note;
  };

  // TAHAP 1: Pelajari naskah
  setStep('study', 'active', 'Menganalisis tokoh, ciri tetap, tempat, benda & suasana...');
  emit('study', 'Tahap 1/5: Mempelajari naskah & merancang adegan...');

  const studyRes = await postAutoJson(
    AI_AUTO_STUDY_ENDPOINT,
    {
      script: trimmedScript,
      provider,
      model: cleanModel,
      ...(reuseSkill
        ? {
            reusedSkill: {
              name: reuseSkill.name,
              skillMd: reuseSkill.skillMd,
              sampleJson: reuseSkill.sampleJson,
            },
          }
        : {}),
    },
    fetchImpl,
    signal,
    userApiKeys,
  );
  if (!studyRes.ok) {
    setStep('study', 'error', studyRes.message);
    emit('study', studyRes.message);
    return {
      ok: false,
      reason: studyRes.aborted ? 'aborted' : 'api',
      failedStep: 'study',
      message: studyRes.message,
    };
  }
  trackFallback(studyRes.payload);
  const parsedStudy = parseAutoStudyResponse(studyRes.payload.text ?? '');
  if (!parsedStudy.ok) {
    setStep('study', 'error', parsedStudy.message);
    emit('study', parsedStudy.message);
    return {
      ok: false,
      reason: 'validation',
      failedStep: 'study',
      message: parsedStudy.message,
    };
  }
  const { study, studyJson } = parsedStudy;
  setStep(
    'study',
    'done',
    `${study.tokoh.length} tokoh · ${study.tempat.length} tempat · ${study.adegan.length} adegan`,
  );

  // TAHAP 2: Buat skill baru khusus naskah (atau pakai ulang untuk Bagian 2)
  let currentSkill: SkillPackage;
  let reusedExistingSkill = false;

  if (reuseSkill) {
    currentSkill = reuseSkill;
    reusedExistingSkill = true;
    setStep('skill', 'skipped', `Memakai ulang skill "${reuseSkill.name}"`);
    emit('skill', `Tahap 2/5: Memakai ulang skill "${reuseSkill.name}" untuk Bagian 2.`);
  } else {
    setStep('skill', 'active', 'Menggambar tokoh, tempat & benda khusus cerita...');
    emit('skill', 'Tahap 2/5: Membuat skill baru berdasarkan contoh "bebas"...');

    let draft: AutoSkillDraft | null = null;
    let lastSkillErr = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) {
        return {
          ok: false,
          reason: 'aborted',
          failedStep: 'skill',
          message: 'Proses mode Otomatis dibatalkan.',
        };
      }
      const skillRes = await postAutoJson(
        AI_AUTO_CREATE_SKILL_ENDPOINT,
        {
          script: trimmedScript,
          studyJson,
          provider,
          model: cleanModel,
        },
        fetchImpl,
        signal,
        userApiKeys,
      );
      if (!skillRes.ok) {
        setStep('skill', 'error', skillRes.message);
        emit('skill', skillRes.message);
        return {
          ok: false,
          reason: skillRes.aborted ? 'aborted' : 'api',
          failedStep: 'skill',
          message: skillRes.message,
        };
      }
      trackFallback(skillRes.payload);
      const parsedSkill = parseAutoSkillResponse(skillRes.payload.text ?? '');
      if (parsedSkill.ok) {
        draft = parsedSkill.draft;
        break;
      }
      lastSkillErr = parsedSkill.message;
      emit('skill', `Tahap 2/5: Memperbaiki kode skill (${lastSkillErr})...`);
    }

    if (!draft) {
      setStep('skill', 'error', lastSkillErr);
      emit('skill', lastSkillErr);
      return {
        ok: false,
        reason: 'validation',
        failedStep: 'skill',
        message: `Gagal membuat skill khusus: ${lastSkillErr}`,
      };
    }

    currentSkill = buildSkillPackageFromAuto(draft);
    setStep('skill', 'done', `Skill "${currentSkill.name}" selesai dibuat`);
  }

  // TAHAP 3: Buat JSON lengkap memakai skill baru/dipakai ulang
  setStep('json', 'active', `Menyusun JSON cerita untuk "${currentSkill.name}"...`);
  emit('json', `Tahap 3/5: Menyusun JSON lengkap memakai "${currentSkill.name}"...`);

  let currentStory: BasicSkillStory | null = null;
  let currentStoryJson = '';
  let lastJsonError: { location: string; message: string } | null = null;

  for (let attempt = 0; attempt <= MAX_AUTO_JSON_REPAIRS; attempt++) {
    if (signal?.aborted) {
      return {
        ok: false,
        reason: 'aborted',
        failedStep: 'json',
        message: 'Proses mode Otomatis dibatalkan.',
      };
    }
    const body: Record<string, unknown> = {
      script: trimmedScript,
      scenePlan: studyJson,
      provider,
      model: cleanModel,
      skillContext: {
        name: currentSkill.name,
        skillMd: currentSkill.skillMd,
        sampleJson: currentSkill.sampleJson,
      },
    };
    if (attempt > 0 && lastJsonError) {
      body.previousJson = currentStoryJson;
      body.validationError = lastJsonError;
      body.repairAttempt = attempt;
      body.maxRepairs = MAX_AUTO_JSON_REPAIRS;
      emit('json', `Tahap 3/5: Memperbaiki JSON cerita (${attempt}/${MAX_AUTO_JSON_REPAIRS})...`);
    }

    const jsonRes = await postAutoJson(
      AI_GENERATE_ENDPOINT,
      body,
      fetchImpl,
      signal,
      userApiKeys,
    );
    if (!jsonRes.ok) {
      setStep('json', 'error', jsonRes.message);
      emit('json', jsonRes.message);
      return {
        ok: false,
        reason: jsonRes.aborted ? 'aborted' : 'api',
        failedStep: 'json',
        message: jsonRes.message,
      };
    }
    trackFallback(jsonRes.payload);
    const extracted = extractJsonText(jsonRes.payload.text ?? '');
    currentStoryJson = extracted;
    const valid = validateBasicSkillStory(extracted);
    if (valid.ok) {
      currentStory = valid.story;
      currentStoryJson = JSON.stringify(valid.story, null, 2);
      break;
    }
    lastJsonError = { location: valid.error.location, message: valid.error.message };
  }

  if (!currentStory) {
    const errMsg = lastJsonError
      ? `JSON cerita tidak valid (${lastJsonError.location}): ${lastJsonError.message}`
      : 'Gagal menyusun JSON cerita.';
    setStep('json', 'error', errMsg);
    emit('json', errMsg);
    return {
      ok: false,
      reason: 'validation',
      failedStep: 'json',
      message: errMsg,
    };
  }
  const totalSec = currentStory.shots.reduce((sum, s) => sum + (Number(s.durasi) || 0), 0);
  setStep('json', 'done', `${currentStory.shots.length} adegan · ${totalSec.toFixed(1)} detik`);

  // TAHAP 4: Jalankan di iframe sandbox, render 1 gambar per adegan, cek dengan Gemini (maks 3 putaran)
  let reviewRounds = 0;
  let reviewSummary: string | null = null;
  let reviewSkippedReason: string | null = null;
  const reviewChanges: AutoReviewChange[] = [];

  if (!captureFrames || maxReviewRounds <= 0) {
    setStep('review', 'skipped', 'Pemeriksaan sandbox dilewati');
    reviewSkippedReason = 'Pemeriksaan gambar sandbox tidak dijalankan.';
  } else {
    for (let round = 1; round <= maxReviewRounds; round++) {
      if (signal?.aborted) {
        return {
          ok: false,
          reason: 'aborted',
          failedStep: 'review',
          message: 'Proses mode Otomatis dibatalkan.',
        };
      }
      setStep(
        'review',
        'active',
        `Putaran ${round}/${maxReviewRounds}: merender 1 gambar per adegan di sandbox...`,
      );
      emit(
        'review',
        `Tahap 4/5: Merender tangkapan adegan di iframe sandbox (putaran ${round}/${maxReviewRounds})...`,
        round,
      );

      let images: CapturedShotFrame[] = [];
      try {
        images = await captureFrames({
          engineJs: currentSkill.engineJs,
          story: currentStory,
          signal,
        });
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return {
            ok: false,
            reason: 'aborted',
            failedStep: 'review',
            message: 'Proses mode Otomatis dibatalkan.',
          };
        }
        reviewSkippedReason =
          err instanceof Error
            ? `Render sandbox putaran ${round} bermasalah: ${err.message}`
            : `Render sandbox putaran ${round} gagal.`;
        break;
      }

      if (images.length === 0) {
        reviewSkippedReason = 'Tidak ada gambar adegan yang berhasil dirender dari sandbox.';
        break;
      }

      setStep(
        'review',
        'active',
        `Putaran ${round}/${maxReviewRounds}: AI memeriksa ${images.length} gambar adegan...`,
      );
      emit(
        'review',
        `Tahap 4/5: Memeriksa ${images.length} gambar terhadap naskah (putaran ${round}/${maxReviewRounds})...`,
        round,
      );

      const revRes = await postAutoJson(
        AI_AUTO_REVIEW_ENDPOINT,
        {
          script: trimmedScript,
          studyJson,
          skillMd: currentSkill.skillMd,
          currentJson: currentStoryJson,
          currentEngineJs: currentSkill.engineJs,
          images,
          round,
          maxRounds: maxReviewRounds,
          provider,
          model: cleanModel,
        },
        fetchImpl,
        signal,
        userApiKeys,
      );
      if (!revRes.ok) {
        if (revRes.aborted) {
          return {
            ok: false,
            reason: 'aborted',
            failedStep: 'review',
            message: revRes.message,
          };
        }
        reviewSkippedReason = `Pemeriksaan gambar putaran ${round} dilewati (${revRes.message}).`;
        break;
      }
      trackFallback(revRes.payload);
      const parsedReview = parseAutoReviewResponse(
        revRes.payload.text ?? '',
        currentStory,
        currentSkill.engineJs,
      );
      reviewRounds = round;

      if (!parsedReview.ok) {
        reviewSkippedReason = `Hasil cek visual putaran ${round} tidak valid (${parsedReview.message}). Versi sebelumnya dipertahankan.`;
        break;
      }

      reviewSummary = parsedReview.summary;
      if (parsedReview.warning) {
        reviewSkippedReason = parsedReview.warning;
      }
      if (!parsedReview.needsFix) {
        break;
      }

      for (const ch of parsedReview.changes) {
        reviewChanges.push({ round, ...ch });
      }
      currentStory = parsedReview.story;
      currentStoryJson = parsedReview.storyJson;
      if (parsedReview.engineUpdated) {
        currentSkill = {
          ...currentSkill,
          engineJs: parsedReview.engineJs,
          sizeBytes: new TextEncoder().encode(
            currentSkill.skillMd + parsedReview.engineJs + currentSkill.sampleJson,
          ).byteLength,
        };
      }
    }

    if (reviewRounds > 0) {
      setStep(
        'review',
        'done',
        `${reviewRounds} putaran selesai · ${reviewChanges.length} perbaikan diterapkan`,
      );
    } else {
      setStep('review', 'skipped', reviewSkippedReason ?? 'Pemeriksaan visual dilewati');
    }
  }

  // TAHAP 5: Pratinjau siap
  setStep('preview', 'done', 'Siap direvisi, disimpan sebagai skill, atau dirender MP4');
  emit('preview', 'Tahap 5/5: Video siap dipratinjau!');

  return {
    ok: true,
    study,
    studyJson,
    skill: currentSkill,
    reusedExistingSkill,
    story: currentStory,
    storyJson: currentStoryJson,
    reviewRounds,
    reviewSummary,
    reviewChanges,
    reviewSkippedReason,
    fallbackNote,
  };
}

/**
 * Applies a natural-language revision instruction to the active Otomatis video
 * (updating story JSON and/or engine.js while enforcing validation).
 */
export async function runAutoRevision(options: {
  instruction: string;
  script: string;
  studyJson: string;
  skill: SkillPackage;
  currentStoryJson: string;
  provider?: AiProviderId;
  model?: string;
  userApiKeys?: UserApiKeyMap;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<AutoRevisionResult> {
  const {
    instruction,
    script,
    studyJson,
    skill,
    currentStoryJson,
    provider = DEFAULT_AI_PROVIDER,
    model = DEFAULT_GEMINI_MODEL,
    userApiKeys,
    signal,
    fetchImpl = fetch,
  } = options;

  const trimmed = instruction.trim();
  if (!trimmed) {
    return {
      ok: false,
      reason: 'api',
      message: 'Tuliskan permintaan revisi dengan kalimat biasa terlebih dahulu.',
    };
  }

  const res = await postAutoJson(
    AI_AUTO_REVISE_ENDPOINT,
    {
      instruction: trimmed,
      script,
      studyJson,
      skillMd: skill.skillMd,
      currentJson: currentStoryJson,
      currentEngineJs: skill.engineJs,
      provider,
      model: model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL,
    },
    fetchImpl,
    signal,
    userApiKeys,
  );
  if (!res.ok) {
    return {
      ok: false,
      reason: res.aborted ? 'aborted' : 'api',
      message: res.message,
    };
  }

  const parsed = parseAutoRevisionResponse(res.payload.text ?? '', skill.engineJs);
  if (!parsed.ok) {
    return {
      ok: false,
      reason: 'validation',
      message: parsed.message,
    };
  }

  const fallbackNote = summarizeFallbackTrail(
    res.payload.fallbackTrail,
    res.payload.providerLabel ?? res.payload.providerUsed,
    res.payload.modelUsed,
  );

  return {
    ok: true,
    summary: parsed.summary,
    story: parsed.story,
    storyJson: parsed.storyJson,
    engineJs: parsed.engineJs,
    engineUpdated: parsed.engineUpdated,
    fallbackNote,
  };
}
