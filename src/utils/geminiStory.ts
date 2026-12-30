import { parseAndValidateStory, type StoryValidationError } from './storyValidator';
import {
  validateBasicSkillStory,
  type BasicSkillStory,
} from './skillPackage';
import type { CapturedShotFrame } from './frameCapture';
import type { Story } from '../types/story';
import {
  dispatchStaticAiEndpoint,
  hasAnyUserApiKey,
  isHtmlPayload,
  isStaticBackendDetected,
  isStaticHostResponse,
  listGeminiModelsDirect,
  listProviderModelsDirect,
  markStaticBackendDetected,
  STATIC_HOST_NO_KEY_MESSAGE,
  stripHtmlToText,
} from './browserAiClient';

export type AiProviderId = 'gemini' | 'openrouter' | 'groq' | 'openai';
export type UserApiKeyMap = Partial<Record<AiProviderId, string>>;
export type CustomModelsMap = Partial<Record<AiProviderId, GeminiModelOption[]>>;

export const AI_PROVIDER_STORAGE = 'studio_cerita_ai_provider';
export const GEMINI_MODEL_STORAGE = 'studio_cerita_gemini_model';
export const USER_API_KEYS_STORAGE = 'studio_cerita_user_api_keys';
export const CUSTOM_MODELS_STORAGE = 'studio_cerita_custom_models';
export const AI_PROVIDERS_ENDPOINT = '/api/ai/providers';
export const AI_PLAN_ENDPOINT = '/api/ai/plan';
export const AI_GENERATE_ENDPOINT = '/api/ai/generate';
export const AI_REVIEW_ENDPOINT = '/api/ai/review';
export const GEMINI_GENERATE_ENDPOINT = '/api/gemini/generate';
export const GEMINI_MODELS_ENDPOINT = '/api/gemini/models';
export const MAX_REPAIR_ATTEMPTS = 3;
export const MAX_REVIEW_ROUNDS = 2;

export interface GeminiModelOption {
  id: string;
  label: string;
  description: string;
  supportsVision?: boolean;
}

export interface AiProviderInfo {
  id: AiProviderId;
  label: string;
  configured: boolean;
  defaultModel: string;
  visionModel: string;
  supportsVision: boolean;
  models: readonly GeminiModelOption[];
  envVarName: string;
}

export interface FallbackTrailItem {
  provider: AiProviderId;
  model: string;
  status?: number;
  reason: string;
}

export const GEMINI_MODEL_OPTIONS: readonly GeminiModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Disarankan)',
    description: 'Cepat, responsif, mendukung gambar, dan hemat kuota.',
    supportsVision: true,
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    description: 'Lebih mendalam, otomatis beralih jika server padat (503).',
    supportsVision: true,
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    description: 'Penalaran lanjut untuk naskah kompleks (kunci berbayar).',
    supportsVision: true,
  },
];

export const DEFAULT_AI_PROVIDER: AiProviderId = 'gemini';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const DEFAULT_AI_PROVIDERS: readonly AiProviderInfo[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    configured: true,
    defaultModel: DEFAULT_GEMINI_MODEL,
    visionModel: DEFAULT_GEMINI_MODEL,
    supportsVision: true,
    models: GEMINI_MODEL_OPTIONS,
    envVarName: 'GEMINI_API_KEY',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    configured: false,
    defaultModel: 'openai/gpt-4o-mini',
    visionModel: 'openai/gpt-4o-mini',
    supportsVision: true,
    models: [
      {
        id: 'openai/gpt-4o-mini',
        label: 'GPT-4o Mini (OpenRouter)',
        description: 'Cepat, hemat biaya, mendukung JSON & pemeriksaan gambar.',
        supportsVision: true,
      },
      {
        id: 'meta-llama/llama-3.3-70b-instruct',
        label: 'Llama 3.3 70B (OpenRouter)',
        description: 'Kuat untuk penyusunan rencana adegan & JSON teks.',
        supportsVision: false,
      },
    ],
    envVarName: 'OPENROUTER_API_KEY',
  },
  {
    id: 'groq',
    label: 'Groq',
    configured: false,
    defaultModel: 'openai/gpt-oss-120b',
    visionModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    supportsVision: true,
    models: [
      {
        id: 'openai/gpt-oss-120b',
        label: 'GPT-OSS 120B (Groq — Disarankan)',
        description: 'Pengganti resmi Llama 3.3 70B di Groq, kuat untuk rencana & JSON.',
        supportsVision: false,
      },
      {
        id: 'openai/gpt-oss-20b',
        label: 'GPT-OSS 20B (Groq — Cepat)',
        description: 'Sangat cepat dan hemat kuota untuk naskah pendek & VO.',
        supportsVision: false,
      },
      {
        id: 'meta-llama/llama-4-scout-17b-16e-instruct',
        label: 'Llama 4 Scout Vision (Groq)',
        description: 'Mendukung pemeriksaan gambar hasil adegan.',
        supportsVision: true,
      },
    ],
    envVarName: 'GROQ_API_KEY',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    configured: false,
    defaultModel: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    supportsVision: true,
    models: [
      {
        id: 'gpt-4o-mini',
        label: 'GPT-4o Mini (OpenAI)',
        description: 'Cepat, mendukung JSON terstruktur & analisis gambar.',
        supportsVision: true,
      },
      {
        id: 'gpt-4o',
        label: 'GPT-4o (OpenAI)',
        description: 'Akurasi tinggi untuk naskah rumit & pemeriksaan visual.',
        supportsVision: true,
      },
    ],
    envVarName: 'OPENAI_API_KEY',
  },
];

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
  return null;
}

export function loadSavedProvider(
  storage: StorageLike | null = getBrowserStorage(),
): AiProviderId {
  if (!storage) return DEFAULT_AI_PROVIDER;
  try {
    const raw = (storage.getItem(AI_PROVIDER_STORAGE) ?? '').trim();
    if (raw === 'gemini' || raw === 'openrouter' || raw === 'groq' || raw === 'openai') {
      return raw;
    }
  } catch {
    // ignore
  }
  return DEFAULT_AI_PROVIDER;
}

export function saveProvider(
  providerId: AiProviderId,
  storage: StorageLike | null = getBrowserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(AI_PROVIDER_STORAGE, providerId);
    return true;
  } catch {
    return false;
  }
}

export function loadSavedModel(storage: StorageLike | null = getBrowserStorage()): string {
  if (!storage) return DEFAULT_GEMINI_MODEL;
  try {
    const raw = (storage.getItem(GEMINI_MODEL_STORAGE) ?? '').trim().replace(/^models\//, '');
    if (raw === 'llama-3.3-70b-versatile') {
      return 'openai/gpt-oss-120b';
    }
    if (raw) {
      return raw;
    }
  } catch {
    // ignore
  }
  return DEFAULT_GEMINI_MODEL;
}

export function saveModel(modelId: string, storage: StorageLike | null = getBrowserStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(GEMINI_MODEL_STORAGE, modelId.trim() || DEFAULT_GEMINI_MODEL);
    return true;
  } catch {
    return false;
  }
}

export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function loadUserApiKeys(
  storage: StorageLike | null = getBrowserStorage(),
): UserApiKeyMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(USER_API_KEYS_STORAGE);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: UserApiKeyMap = {};
    for (const id of ['gemini', 'openrouter', 'groq', 'openai'] as const) {
      const val = (parsed as Record<string, unknown>)[id];
      if (typeof val === 'string' && val.trim()) {
        out[id] = val.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveUserApiKeys(
  keys: UserApiKeyMap,
  storage: StorageLike | null = getBrowserStorage(),
): boolean {
  if (!storage) return false;
  try {
    const cleaned: UserApiKeyMap = {};
    for (const id of ['gemini', 'openrouter', 'groq', 'openai'] as const) {
      const val = keys[id]?.trim();
      if (val) cleaned[id] = val;
    }
    if (Object.keys(cleaned).length === 0) {
      storage.removeItem(USER_API_KEYS_STORAGE);
    } else {
      storage.setItem(USER_API_KEYS_STORAGE, JSON.stringify(cleaned));
    }
    return true;
  } catch {
    return false;
  }
}

export function loadCustomModels(
  storage: StorageLike | null = getBrowserStorage(),
): CustomModelsMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(CUSTOM_MODELS_STORAGE);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: CustomModelsMap = {};
    for (const id of ['gemini', 'openrouter', 'groq', 'openai'] as const) {
      const list = (parsed as Record<string, unknown>)[id];
      if (!Array.isArray(list)) continue;
      out[id] = list
        .filter(
          (item): item is GeminiModelOption =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as Record<string, unknown>).id === 'string' &&
            Boolean(((item as Record<string, unknown>).id as string).trim()),
        )
        .map((item) => ({
          id: item.id.trim().replace(/^models\//, ''),
          label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : item.id.trim(),
          description:
            typeof item.description === 'string' && item.description.trim()
              ? item.description.trim()
              : 'Model kustom yang ditambahkan pengguna.',
          supportsVision: item.supportsVision ?? true,
        }));
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCustomModels(
  customModels: CustomModelsMap,
  storage: StorageLike | null = getBrowserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CUSTOM_MODELS_STORAGE, JSON.stringify(customModels));
    return true;
  } catch {
    return false;
  }
}

export function buildUserKeyHeaders(userApiKeys?: UserApiKeyMap): Record<string, string> {
  if (!userApiKeys) return {};
  const cleaned: UserApiKeyMap = {};
  for (const id of ['gemini', 'openrouter', 'groq', 'openai'] as const) {
    const val = userApiKeys[id]?.trim();
    if (val) cleaned[id] = val;
  }
  if (Object.keys(cleaned).length === 0) return {};
  return { 'x-user-api-keys': JSON.stringify(cleaned) };
}

export function extractJsonText(raw: string): string {
  // Remove reasoning blocks (e.g. <think>...</think>) emitted by some open-weight reasoning models
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = withoutThink.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : withoutThink;
  if (candidate.startsWith('{') || candidate.startsWith('[')) {
    return candidate;
  }
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1).trim();
  }
  return candidate;
}

export function formatApiError(status: number, rawBody: string): string {
  let detail = '';
  const looksLikeHtml = isHtmlPayload(rawBody);

  if (looksLikeHtml) {
    if (status === 405) {
      return STATIC_HOST_NO_KEY_MESSAGE;
    }
    const plain = stripHtmlToText(rawBody).slice(0, 140);
    return plain
      ? `Server mengembalikan halaman HTML (${status}): ${plain}`
      : `Server mengembalikan halaman HTML (${status}). Pastikan API key diisi di Pengaturan jika berjalan di hosting statis.`;
  }

  try {
    const parsed = JSON.parse(rawBody) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed?.error === 'string') {
      detail = parsed.error;
    } else if (typeof parsed?.error?.message === 'string') {
      detail = parsed.error.message;
    } else if (typeof parsed?.message === 'string') {
      detail = parsed.message;
    }
  } catch {
    detail = rawBody.slice(0, 200).trim();
  }

  if (status === 413 || /request too large|tokens per minute|payload too large/i.test(detail)) {
    return 'Ukuran prompt terlalu besar untuk batas token penyedia AI (413). Gunakan naskah lebih ringkas atau pilih Gemini di Pengaturan.';
  }
  if (detail) {
    return detail;
  }
  if (status === 405) {
    return STATIC_HOST_NO_KEY_MESSAGE;
  }
  if (status === 402) {
    return 'Kredit/saldo penyedia AI tidak cukup (402). Di OpenRouter tekan "Muat model" di Pengaturan lalu pilih model berakhiran :free.';
  }
  if (status === 503) {
    return 'Server AI sedang padat/sibuk sementara (503). Coba lagi atau pilih penyedia/model lain di Pengaturan.';
  }
  if (status === 404) {
    return 'Model AI tidak ditemukan atau sudah dihentikan (404). Buka Pengaturan lalu klik "Muat model" untuk memilih model aktif.';
  }
  if (status === 429) {
    return 'Kuota AI terlampaui (429). Tunggu sebentar atau ganti model/penyedia di Pengaturan.';
  }
  return `Permintaan ke server gagal (${status}).`;
}

export function summarizeFallbackTrail(
  trail: FallbackTrailItem[] | undefined,
  providerUsed: string | undefined,
  modelUsed: string | undefined,
): string | null {
  if (!trail || trail.length === 0) return null;
  const first = trail[0];
  const from = `${first.provider} (${first.model})`;
  const to = providerUsed ? `${providerUsed}${modelUsed ? ` (${modelUsed})` : ''}` : 'AI cadangan';
  const statusTag = first.status ? ` [${first.status}]` : '';
  return `Otomatis beralih dari ${from}${statusTag} ke ${to}.`;
}

export async function fetchAiProviders(
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<
  | { ok: true; providers: AiProviderInfo[] }
  | { ok: false; message: string; staticHost?: boolean }
> {
  try {
    const response = await fetchImpl(AI_PROVIDERS_ENDPOINT, { method: 'GET', signal });
    const contentType = response.headers?.get?.('content-type') ?? '';
    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      if (isStaticHostResponse(response.status, contentType, bodyText)) {
        markStaticBackendDetected();
        return { ok: false, staticHost: true, message: STATIC_HOST_NO_KEY_MESSAGE };
      }
      return { ok: false, message: formatApiError(response.status, bodyText) };
    }
    const rawText = await response.text();
    if (isStaticHostResponse(response.status, contentType, rawText)) {
      markStaticBackendDetected();
      return { ok: false, staticHost: true, message: STATIC_HOST_NO_KEY_MESSAGE };
    }
    const payload = JSON.parse(rawText) as { providers?: AiProviderInfo[] };
    if (!Array.isArray(payload.providers) || payload.providers.length === 0) {
      return { ok: false, message: 'Daftar penyedia AI tidak tersedia.' };
    }
    return { ok: true, providers: payload.providers };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Gagal mengambil daftar penyedia AI: ${err.message}`
          : 'Gagal mengambil daftar penyedia AI.',
    };
  }
}

export async function fetchAvailableGeminiModels(
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
  userApiKeys?: UserApiKeyMap,
): Promise<{ ok: true; models: GeminiModelOption[] } | { ok: false; message: string }> {
  const browserGeminiKey = userApiKeys?.gemini?.trim() ?? '';
  if (isStaticBackendDetected() && browserGeminiKey) {
    return listGeminiModelsDirect(browserGeminiKey, fetchImpl, signal);
  }

  let response: Response;
  try {
    const extraHeaders = buildUserKeyHeaders(userApiKeys);
    response = await fetchImpl(GEMINI_MODELS_ENDPOINT, {
      method: 'GET',
      ...(Object.keys(extraHeaders).length > 0 ? { headers: extraHeaders } : {}),
      signal,
    });
  } catch (err) {
    if (browserGeminiKey) {
      return listGeminiModelsDirect(browserGeminiKey, fetchImpl, signal);
    }
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Gagal mengambil daftar model dari server: ${err.message}`
          : 'Gagal mengambil daftar model dari server.',
    };
  }

  const contentType = response.headers?.get?.('content-type') ?? '';
  if (!response.ok) {
    let bodyText = '';
    try {
      bodyText = await response.text();
    } catch {
      // ignore
    }
    if (isStaticHostResponse(response.status, contentType, bodyText)) {
      markStaticBackendDetected();
      if (browserGeminiKey) {
        return listGeminiModelsDirect(browserGeminiKey, fetchImpl, signal);
      }
      return { ok: false, message: STATIC_HOST_NO_KEY_MESSAGE };
    }
    return {
      ok: false,
      message: formatApiError(response.status, bodyText),
    };
  }

  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    return { ok: false, message: 'Respons daftar model tidak valid.' };
  }
  if (isStaticHostResponse(response.status, contentType, rawText)) {
    markStaticBackendDetected();
    if (browserGeminiKey) {
      return listGeminiModelsDirect(browserGeminiKey, fetchImpl, signal);
    }
    return { ok: false, message: STATIC_HOST_NO_KEY_MESSAGE };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      message: 'Respons daftar model tidak valid.',
    };
  }

  const rawModels =
    typeof payload === 'object' &&
    payload !== null &&
    Array.isArray((payload as Record<string, unknown>).models)
      ? ((payload as Record<string, unknown>).models as GeminiModelOption[])
      : [];

  if (rawModels.length === 0) {
    return {
      ok: false,
      message: 'Tidak ada model teks Gemini yang ditemukan pada server.',
    };
  }

  return { ok: true, models: rawModels };
}

export const AI_MODELS_ENDPOINT = '/api/ai/models';

export async function fetchProviderModels(
  provider: AiProviderId,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
  userApiKeys?: UserApiKeyMap,
): Promise<{ ok: true; models: GeminiModelOption[] } | { ok: false; message: string }> {
  if (provider === 'gemini') {
    return fetchAvailableGeminiModels(fetchImpl, signal, userApiKeys);
  }
  const browserKey = userApiKeys?.[provider]?.trim() ?? '';
  if (isStaticBackendDetected() && (browserKey || provider === 'openrouter')) {
    return listProviderModelsDirect(provider, browserKey, fetchImpl, signal);
  }

  let response: Response;
  try {
    const extraHeaders = buildUserKeyHeaders(userApiKeys);
    response = await fetchImpl(`${AI_MODELS_ENDPOINT}?provider=${encodeURIComponent(provider)}`, {
      method: 'GET',
      ...(Object.keys(extraHeaders).length > 0 ? { headers: extraHeaders } : {}),
      signal,
    });
  } catch (err) {
    if (browserKey || provider === 'openrouter') {
      return listProviderModelsDirect(provider, browserKey, fetchImpl, signal);
    }
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Gagal mengambil daftar model: ${err.message}`
          : 'Gagal mengambil daftar model.',
    };
  }

  const contentType = response.headers?.get?.('content-type') ?? '';
  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    if (isStaticHostResponse(response.status, contentType, bodyText)) {
      markStaticBackendDetected();
      if (browserKey || provider === 'openrouter') {
        return listProviderModelsDirect(provider, browserKey, fetchImpl, signal);
      }
      return { ok: false, message: STATIC_HOST_NO_KEY_MESSAGE };
    }
    return { ok: false, message: formatApiError(response.status, bodyText) };
  }

  const rawText = await response.text().catch(() => '');
  if (isStaticHostResponse(response.status, contentType, rawText)) {
    markStaticBackendDetected();
    if (browserKey || provider === 'openrouter') {
      return listProviderModelsDirect(provider, browserKey, fetchImpl, signal);
    }
    return { ok: false, message: STATIC_HOST_NO_KEY_MESSAGE };
  }

  try {
    const payload = JSON.parse(rawText) as { models?: GeminiModelOption[] };
    const list = Array.isArray(payload.models) ? payload.models : [];
    if (list.length === 0) {
      return { ok: false, message: 'Tidak ada model aktif ditemukan untuk penyedia ini.' };
    }
    return { ok: true, models: list };
  } catch {
    return { ok: false, message: 'Respons daftar model tidak valid.' };
  }
}

export interface VisualReviewChange {
  round: number;
  shot: number;
  masalah: string;
  tindakan: string;
}

export interface ParsedReviewResponse {
  ok: true;
  needsFix: boolean;
  summary: string;
  changes: Array<{ shot: number; masalah: string; tindakan: string }>;
  story: Story;
  jsonText: string;
}

export function parseReviewResponse(
  rawText: string,
): ParsedReviewResponse | { ok: false; error: StoryValidationError } {
  const cleaned = extractJsonText(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      error: {
        message: 'Respons pemeriksaan visual bukan JSON valid.',
        location: 'Hasil review',
      },
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      error: {
        message: 'Respons pemeriksaan visual harus berupa objek JSON.',
        location: 'Hasil review',
      },
    };
  }

  const rec = parsed as Record<string, unknown>;
  const storyObj = rec.story;
  if (typeof storyObj !== 'object' || storyObj === null) {
    return {
      ok: false,
      error: {
        message: 'Respons pemeriksaan visual tidak menyertakan objek "story".',
        location: 'story',
      },
    };
  }

  const storyJson = JSON.stringify(storyObj, null, 2);
  const validation = parseAndValidateStory(storyJson);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const rawChanges = Array.isArray(rec.perubahan) ? rec.perubahan : [];
  const changes: Array<{ shot: number; masalah: string; tindakan: string }> = [];
  for (const item of rawChanges) {
    if (typeof item !== 'object' || item === null) continue;
    const c = item as Record<string, unknown>;
    const shotNum =
      typeof c.shot === 'number' && Number.isFinite(c.shot) ? Math.max(1, Math.round(c.shot)) : 1;
    const masalah =
      typeof c.masalah === 'string' && c.masalah.trim() ? c.masalah.trim() : 'perbaikan visual';
    const tindakan =
      typeof c.tindakan === 'string' && c.tindakan.trim()
        ? c.tindakan.trim()
        : 'Menyesuaikan parameter adegan.';
    changes.push({ shot: shotNum, masalah, tindakan });
  }

  const needsFix = Boolean(rec.perlu_perbaikan) || changes.length > 0;
  const summary =
    typeof rec.ringkasan === 'string' && rec.ringkasan.trim()
      ? rec.ringkasan.trim()
      : needsFix
        ? 'Beberapa adegan telah diperbaiki berdasarkan pemeriksaan gambar.'
        : 'Semua gambar adegan sudah sesuai dan terbaca jelas.';

  return {
    ok: true,
    needsFix,
    summary,
    changes,
    story: validation.story,
    jsonText: JSON.stringify(validation.story, null, 2),
  };
}

export interface GenerateStoryProgress {
  attempt: number;
  maxRepairs: number;
  phase: 'planning' | 'generating' | 'repairing' | 'capturing' | 'reviewing';
  reviewRound?: number;
  maxReviewRounds?: number;
  lastError?: StoryValidationError;
}

export type GenerateStoryResult =
  | {
      ok: true;
      story: Story;
      jsonText: string;
      repairCount: number;
      scenePlan?: string;
      providerUsed?: AiProviderId;
      providerLabel?: string;
      modelUsed?: string;
      fallbackNote?: string | null;
      preVisualReviewJson?: string | null;
      visualReviewRounds?: number;
      visualReviewSummary?: string | null;
      visualReviewChanges?: VisualReviewChange[];
      visualReviewSkippedReason?: string | null;
    }
  | {
      ok: false;
      reason: 'validation';
      error: StoryValidationError;
      lastJsonText: string;
      repairCount: number;
    }
  | {
      ok: false;
      reason: 'api' | 'aborted';
      message: string;
      lastJsonText?: string;
    };

export interface GenerateStoryOptions {
  script: string;
  provider?: AiProviderId;
  model?: string;
  userApiKeys?: UserApiKeyMap;
  maxRepairs?: number;
  maxReviewRounds?: number;
  endpoint?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onProgress?: (progress: GenerateStoryProgress) => void;
  captureFrames?: (story: Story) => Promise<CapturedShotFrame[]> | CapturedShotFrame[];
}

interface ServerAiSuccessPayload {
  text?: string;
  providerUsed?: AiProviderId;
  providerLabel?: string;
  modelUsed?: string;
  fallbackTrail?: FallbackTrailItem[];
}

async function postJsonToServer(
  endpoint: string,
  body: Record<string, unknown>,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  userApiKeys?: UserApiKeyMap,
): Promise<{ ok: true; payload: ServerAiSuccessPayload } | { ok: false; aborted: boolean; message: string }> {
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
      return { ok: false, aborted: true, message: 'Proses pembuatan video dibatalkan.' };
    }
    return {
      ok: false,
      aborted: false,
      message:
        err instanceof Error
          ? `Gagal menghubungi server: ${err.message}`
          : 'Gagal menghubungi server. Periksa koneksi internet Anda.',
    };
  }

  const contentType = response.headers?.get?.('content-type') ?? '';
  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    if (isStaticHostResponse(response.status, contentType, bodyText)) {
      markStaticBackendDetected();
      return dispatchStaticAiEndpoint(endpoint, body, userApiKeys, fetchImpl, signal);
    }
    return { ok: false, aborted: false, message: formatApiError(response.status, bodyText) };
  }

  const rawText = await response.text().catch(() => '');
  if (isStaticHostResponse(response.status, contentType, rawText)) {
    markStaticBackendDetected();
    return dispatchStaticAiEndpoint(endpoint, body, userApiKeys, fetchImpl, signal);
  }

  try {
    const payload = JSON.parse(rawText) as ServerAiSuccessPayload;
    return { ok: true, payload };
  } catch {
    return {
      ok: false,
      aborted: false,
      message: 'Respons server tidak dapat dibaca sebagai JSON.',
    };
  }
}

/**
 * Legacy helper kept backwards-compatible for direct generate + repair tests.
 */
export async function generateStoryFromScript(
  options: GenerateStoryOptions,
): Promise<GenerateStoryResult> {
  const {
    script,
    provider = DEFAULT_AI_PROVIDER,
    model = DEFAULT_GEMINI_MODEL,
    maxRepairs = MAX_REPAIR_ATTEMPTS,
    endpoint = GEMINI_GENERATE_ENDPOINT,
    signal,
    fetchImpl = fetch,
    onProgress,
  } = options;

  const trimmedScript = script.trim();
  if (!trimmedScript) {
    return {
      ok: false,
      reason: 'api',
      message: 'Kotak Naskah masih kosong. Tulis naskah cerita terlebih dahulu.',
    };
  }

  const cleanModel = model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL;
  let lastJsonText = '';
  let lastError: StoryValidationError | undefined;

  for (let attempt = 0; attempt <= maxRepairs; attempt++) {
    if (signal?.aborted) {
      return {
        ok: false,
        reason: 'aborted',
        message: 'Proses pembuatan JSON dibatalkan.',
        lastJsonText: lastJsonText || undefined,
      };
    }

    onProgress?.({
      attempt,
      maxRepairs,
      phase: attempt === 0 ? 'generating' : 'repairing',
      lastError,
    });

    const requestBody: Record<string, unknown> = {
      script: trimmedScript,
      provider,
      model: cleanModel,
    };

    if (attempt > 0 && lastError) {
      requestBody.previousJson = lastJsonText;
      requestBody.validationError = {
        location: lastError.location,
        message: lastError.message,
        snippet: lastError.snippet,
      };
      requestBody.repairAttempt = attempt;
      requestBody.maxRepairs = maxRepairs;
    }

    const res = await postJsonToServer(
      endpoint,
      requestBody,
      fetchImpl,
      signal,
      options.userApiKeys,
    );
    if (!res.ok) {
      return {
        ok: false,
        reason: res.aborted ? 'aborted' : 'api',
        message: res.message,
        lastJsonText: lastJsonText || undefined,
      };
    }

    const extracted = extractJsonText(res.payload.text ?? '');
    lastJsonText = extracted;

    const validation = parseAndValidateStory(extracted);
    if (validation.ok) {
      return {
        ok: true,
        story: validation.story,
        jsonText: JSON.stringify(validation.story, null, 2),
        repairCount: attempt,
        providerUsed: res.payload.providerUsed,
        providerLabel: res.payload.providerLabel,
        modelUsed: res.payload.modelUsed,
        fallbackNote: summarizeFallbackTrail(
          res.payload.fallbackTrail,
          res.payload.providerLabel ?? res.payload.providerUsed,
          res.payload.modelUsed,
        ),
      };
    }

    lastError = validation.error;

    if (attempt >= maxRepairs) {
      return {
        ok: false,
        reason: 'validation',
        error: validation.error,
        lastJsonText: extracted,
        repairCount: attempt,
      };
    }
  }

  return {
    ok: false,
    reason: 'api',
    message: 'Gagal membuat JSON cerita.',
    lastJsonText: lastJsonText || undefined,
  };
}

/**
 * Full multi-step AI pipeline:
 * 1) Scene planning (/api/ai/plan)
 * 2) Write JSON with PANDUAN_JSON.md + validator repair loop max 3x (/api/ai/generate)
 * 3) Capture 1 image from middle of each shot
 * 4) Visual review & fix loop max 2 rounds (/api/ai/review) with undo snapshot
 */
export async function runFullStoryPipeline(
  options: GenerateStoryOptions,
): Promise<GenerateStoryResult> {
  const {
    script,
    provider = DEFAULT_AI_PROVIDER,
    model = DEFAULT_GEMINI_MODEL,
    maxRepairs = MAX_REPAIR_ATTEMPTS,
    maxReviewRounds = MAX_REVIEW_ROUNDS,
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
      message: 'Kotak Naskah masih kosong. Tulis naskah cerita terlebih dahulu.',
    };
  }

  const cleanModel = model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL;
  let fallbackNote: string | null = null;
  let providerUsed: AiProviderId | undefined;
  let providerLabel: string | undefined;
  let modelUsed: string | undefined;

  const trackMeta = (payload: ServerAiSuccessPayload) => {
    if (payload.providerUsed) providerUsed = payload.providerUsed;
    if (payload.providerLabel) providerLabel = payload.providerLabel;
    if (payload.modelUsed) modelUsed = payload.modelUsed;
    const note = summarizeFallbackTrail(
      payload.fallbackTrail,
      payload.providerLabel ?? payload.providerUsed,
      payload.modelUsed,
    );
    if (note && !fallbackNote) {
      fallbackNote = note;
    }
  };

  // STEP 1: Scene plan
  onProgress?.({ attempt: 0, maxRepairs, phase: 'planning' });
  let scenePlan = '';
  const planRes = await postJsonToServer(
    AI_PLAN_ENDPOINT,
    { script: trimmedScript, provider, model: cleanModel },
    fetchImpl,
    signal,
    options.userApiKeys,
  );
  if (!planRes.ok) {
    if (planRes.aborted) {
      return { ok: false, reason: 'aborted', message: planRes.message };
    }
    // If all providers failed on plan (e.g. missing keys), fail fast instead of looping
    if (/Belum ada API key|API key.*tidak valid/i.test(planRes.message)) {
      return { ok: false, reason: 'api', message: planRes.message };
    }
  } else {
    trackMeta(planRes.payload);
    scenePlan = extractJsonText(planRes.payload.text ?? '');
  }

  // STEP 2: Generate JSON + validator repair loop (max 3 retries)
  let currentStory: Story | null = null;
  let currentJsonText = '';
  let lastError: StoryValidationError | undefined;
  let repairCount = 0;

  for (let attempt = 0; attempt <= maxRepairs; attempt++) {
    if (signal?.aborted) {
      return {
        ok: false,
        reason: 'aborted',
        message: 'Proses pembuatan JSON dibatalkan.',
        lastJsonText: currentJsonText || undefined,
      };
    }

    onProgress?.({
      attempt,
      maxRepairs,
      phase: attempt === 0 ? 'generating' : 'repairing',
      lastError,
    });

    const body: Record<string, unknown> = {
      script: trimmedScript,
      provider,
      model: cleanModel,
      ...(scenePlan ? { scenePlan } : {}),
    };
    if (attempt > 0 && lastError) {
      body.previousJson = currentJsonText;
      body.validationError = {
        location: lastError.location,
        message: lastError.message,
        snippet: lastError.snippet,
      };
      body.repairAttempt = attempt;
      body.maxRepairs = maxRepairs;
    }

    const genRes = await postJsonToServer(
      AI_GENERATE_ENDPOINT,
      body,
      fetchImpl,
      signal,
      options.userApiKeys,
    );
    if (!genRes.ok) {
      return {
        ok: false,
        reason: genRes.aborted ? 'aborted' : 'api',
        message: genRes.message,
        lastJsonText: currentJsonText || undefined,
      };
    }

    trackMeta(genRes.payload);
    const extracted = extractJsonText(genRes.payload.text ?? '');
    currentJsonText = extracted;

    const validation = parseAndValidateStory(extracted);
    if (validation.ok) {
      currentStory = validation.story;
      currentJsonText = JSON.stringify(validation.story, null, 2);
      repairCount = attempt;
      break;
    }

    lastError = validation.error;
    if (attempt >= maxRepairs) {
      return {
        ok: false,
        reason: 'validation',
        error: validation.error,
        lastJsonText: extracted,
        repairCount: attempt,
      };
    }
  }

  if (!currentStory) {
    return {
      ok: false,
      reason: 'api',
      message: 'Gagal membuat JSON cerita.',
    };
  }

  // STEP 3 & 4: Mid-shot frame capture + Visual AI QA review loop (max 2 rounds)
  if (!captureFrames || maxReviewRounds <= 0) {
    return {
      ok: true,
      story: currentStory,
      jsonText: currentJsonText,
      repairCount,
      scenePlan: scenePlan || undefined,
      providerUsed,
      providerLabel,
      modelUsed,
      fallbackNote,
      visualReviewRounds: 0,
      visualReviewChanges: [],
      preVisualReviewJson: null,
    };
  }

  const initialValidatedJson = currentJsonText;
  let preVisualReviewJson: string | null = null;
  let visualReviewRounds = 0;
  let visualReviewSummary: string | null = null;
  let visualReviewSkippedReason: string | null = null;
  const visualReviewChanges: VisualReviewChange[] = [];

  for (let round = 1; round <= maxReviewRounds; round++) {
    if (signal?.aborted) {
      return {
        ok: false,
        reason: 'aborted',
        message: 'Proses pemeriksaan visual dibatalkan.',
        lastJsonText: currentJsonText,
      };
    }

    onProgress?.({
      attempt: repairCount,
      maxRepairs,
      phase: 'capturing',
      reviewRound: round,
      maxReviewRounds,
    });

    let images: CapturedShotFrame[] = [];
    try {
      images = await captureFrames(currentStory);
    } catch (err) {
      visualReviewSkippedReason =
        err instanceof Error
          ? `Pemeriksaan gambar dilewati: ${err.message}`
          : 'Pemeriksaan gambar dilewati karena pratinjau belum siap.';
      break;
    }

    if (images.length === 0) {
      visualReviewSkippedReason = 'Tidak ada gambar adegan yang bisa diambil.';
      break;
    }

    onProgress?.({
      attempt: repairCount,
      maxRepairs,
      phase: 'reviewing',
      reviewRound: round,
      maxReviewRounds,
    });

    const reviewRes = await postJsonToServer(
      AI_REVIEW_ENDPOINT,
      {
        provider,
        model: cleanModel,
        script: trimmedScript,
        scenePlan: scenePlan || undefined,
        currentJson: currentJsonText,
        images,
        round,
        maxRounds: maxReviewRounds,
      },
      fetchImpl,
      signal,
      options.userApiKeys,
    );

    if (!reviewRes.ok) {
      if (reviewRes.aborted) {
        return {
          ok: false,
          reason: 'aborted',
          message: reviewRes.message,
          lastJsonText: currentJsonText,
        };
      }
      // Keep the already-validated story cleanly and explain why review was skipped
      visualReviewSkippedReason = `Pemeriksaan gambar putaran ${round} dilewati (${reviewRes.message}).`;
      break;
    }

    trackMeta(reviewRes.payload);
    const parsedReview = parseReviewResponse(reviewRes.payload.text ?? '');
    visualReviewRounds = round;

    if (!parsedReview.ok) {
      visualReviewSkippedReason = `Hasil perbaikan gambar putaran ${round} tidak valid (${parsedReview.error.message}). Versi valid sebelumnya dipertahankan.`;
      break;
    }

    visualReviewSummary = parsedReview.summary;

    if (!parsedReview.needsFix) {
      break;
    }

    if (preVisualReviewJson === null) {
      preVisualReviewJson = initialValidatedJson;
    }

    for (const ch of parsedReview.changes) {
      visualReviewChanges.push({ round, ...ch });
    }

    currentStory = parsedReview.story;
    currentJsonText = parsedReview.jsonText;
  }

  return {
    ok: true,
    story: currentStory,
    jsonText: currentJsonText,
    repairCount,
    scenePlan: scenePlan || undefined,
    providerUsed,
    providerLabel,
    modelUsed,
    fallbackNote,
    preVisualReviewJson,
    visualReviewRounds,
    visualReviewSummary,
    visualReviewChanges,
    visualReviewSkippedReason,
  };
}

export type SkillStoryGenerateResult =
  | {
      ok: true;
      story: BasicSkillStory;
      jsonText: string;
      repairCount: number;
      providerUsed?: AiProviderId;
      providerLabel?: string;
      modelUsed?: string;
      fallbackNote?: string | null;
    }
  | {
      ok: false;
      reason: 'validation';
      error: StoryValidationError;
      lastJsonText: string;
      repairCount: number;
    }
  | {
      ok: false;
      reason: 'api' | 'aborted';
      message: string;
      lastJsonText?: string;
    };

/**
 * Generates story JSON for an uploaded custom skill engine.
 * Sends SKILL.md, contoh.json, and naskah to the server and validates basic JSON + non-empty shots.
 */
export async function runSkillStoryPipeline(options: {
  script: string;
  skill: { name: string; skillMd: string; sampleJson: string };
  provider?: AiProviderId;
  model?: string;
  userApiKeys?: UserApiKeyMap;
  maxRepairs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onProgress?: (progress: GenerateStoryProgress) => void;
}): Promise<SkillStoryGenerateResult> {
  const {
    script,
    skill,
    provider = DEFAULT_AI_PROVIDER,
    model = DEFAULT_GEMINI_MODEL,
    userApiKeys,
    maxRepairs = MAX_REPAIR_ATTEMPTS,
    signal,
    fetchImpl = fetch,
    onProgress,
  } = options;

  const trimmedScript = script.trim();
  if (!trimmedScript) {
    return {
      ok: false,
      reason: 'api',
      message: 'Kotak Naskah masih kosong. Tulis naskah cerita terlebih dahulu.',
    };
  }

  const cleanModel = model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL;
  let lastJsonText = '';
  let lastError: StoryValidationError | undefined;
  let fallbackNote: string | null = null;

  for (let attempt = 0; attempt <= maxRepairs; attempt++) {
    if (signal?.aborted) {
      return {
        ok: false,
        reason: 'aborted',
        message: 'Proses pembuatan JSON dibatalkan.',
        lastJsonText: lastJsonText || undefined,
      };
    }

    onProgress?.({
      attempt,
      maxRepairs,
      phase: attempt === 0 ? 'generating' : 'repairing',
      lastError,
    });

    const body: Record<string, unknown> = {
      script: trimmedScript,
      provider,
      model: cleanModel,
      skillContext: {
        name: skill.name,
        skillMd: skill.skillMd,
        sampleJson: skill.sampleJson,
      },
    };
    if (attempt > 0 && lastError) {
      body.previousJson = lastJsonText;
      body.validationError = {
        location: lastError.location,
        message: lastError.message,
      };
      body.repairAttempt = attempt;
      body.maxRepairs = maxRepairs;
    }

    const res = await postJsonToServer(
      AI_GENERATE_ENDPOINT,
      body,
      fetchImpl,
      signal,
      userApiKeys,
    );
    if (!res.ok) {
      return {
        ok: false,
        reason: res.aborted ? 'aborted' : 'api',
        message: res.message,
        lastJsonText: lastJsonText || undefined,
      };
    }

    const note = summarizeFallbackTrail(
      res.payload.fallbackTrail,
      res.payload.providerLabel ?? res.payload.providerUsed,
      res.payload.modelUsed,
    );
    if (note && !fallbackNote) fallbackNote = note;

    const extracted = extractJsonText(res.payload.text ?? '');
    lastJsonText = extracted;

    const check = validateBasicSkillStory(extracted);
    if (check.ok) {
      return {
        ok: true,
        story: check.story,
        jsonText: JSON.stringify(check.story, null, 2),
        repairCount: attempt,
        providerUsed: res.payload.providerUsed,
        providerLabel: res.payload.providerLabel,
        modelUsed: res.payload.modelUsed,
        fallbackNote,
      };
    }

    lastError = { location: check.error.location, message: check.error.message };
    if (attempt >= maxRepairs) {
      return {
        ok: false,
        reason: 'validation',
        error: lastError,
        lastJsonText: extracted,
        repairCount: attempt,
      };
    }
  }

  return {
    ok: false,
    reason: 'api',
    message: 'Gagal membuat JSON cerita untuk skill ini.',
  };
}
