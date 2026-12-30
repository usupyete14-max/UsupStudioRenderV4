import {
  buildAutoJsonWithStudyPrompt,
  buildAutoReviewPrompt,
  buildAutoReviewSystemInstruction,
  buildAutoRevisionPrompt,
  buildAutoRevisionSystemInstruction,
  buildAutoSkillPrompt,
  buildAutoSkillSystemInstruction,
  buildAutoStudyPrompt,
  buildAutoStudySystemInstruction,
  buildJsonInitialPrompt,
  buildJsonRepairPrompt,
  buildJsonSystemInstruction,
  buildPlanPrompt,
  buildPlanSystemInstruction,
  buildReviewPrompt,
  buildReviewSystemInstruction,
  buildSkillJsonPrompt,
  buildSkillJsonSystemInstruction,
  buildSkillRepairPrompt,
  buildVoScriptPrompt,
  buildVoScriptSystemInstruction,
} from './aiPrompts';
import { BEBAS_SKILL_TEMPLATE } from './bebasSkillTemplate';

export type DirectAiProviderId = 'gemini' | 'openrouter' | 'groq' | 'openai';
export type DirectUserApiKeyMap = Partial<Record<DirectAiProviderId, string>>;

export interface DirectFallbackTrailItem {
  provider: DirectAiProviderId;
  model: string;
  status?: number;
  reason: string;
}

export interface DirectModelOption {
  id: string;
  label: string;
  description: string;
  supportsVision?: boolean;
}

export interface DirectAiImageInput {
  shotIndex: number;
  mimeType: string;
  data: string;
}

export interface DirectAiSuccessPayload {
  text: string;
  providerUsed: DirectAiProviderId;
  providerLabel: string;
  modelUsed: string;
  fallbackTrail: DirectFallbackTrailItem[];
  directBrowser: true;
}

interface DirectProviderMeta {
  id: DirectAiProviderId;
  label: string;
  defaultModel: string;
  visionModel: string;
  endpoint: string;
  nonVisionModels: readonly string[];
}

const DIRECT_PROVIDER_META: Record<DirectAiProviderId, DirectProviderMeta> = {
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    defaultModel: 'gemini-3.5-flash-lite',
    visionModel: 'gemini-3.5-flash-lite',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    nonVisionModels: [],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultModel: 'openai/gpt-4o-mini',
    visionModel: 'openai/gpt-4o-mini',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    nonVisionModels: ['meta-llama/llama-3.3-70b-instruct'],
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    defaultModel: 'openai/gpt-oss-120b',
    visionModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    nonVisionModels: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    nonVisionModels: [],
  },
};

const PROVIDER_ORDER: readonly DirectAiProviderId[] = ['gemini', 'openrouter', 'groq', 'openai'];

export const STATIC_HOST_NO_KEY_MESSAGE =
  'Hosting statis (seperti GitHub Pages) tidak memiliki server /api. Buka Pengaturan lalu isi API key Anda sendiri (Groq, Gemini, OpenRouter, atau OpenAI) agar AI berjalan langsung dari browser.';

// Remembers in-session when the host has no /api/* Express server (e.g. GitHub Pages)
// so subsequent pipeline stages call the provider API directly without hitting 405 repeatedly.
let staticBackendDetected = false;
let cachedPanduanJson: string | null = null;

export function isStaticBackendDetected(): boolean {
  return staticBackendDetected;
}

export function markStaticBackendDetected(): void {
  staticBackendDetected = true;
}

export function resetStaticBackendDetectedForTests(): void {
  staticBackendDetected = false;
}

export function hasAnyUserApiKey(userApiKeys?: DirectUserApiKeyMap): boolean {
  if (!userApiKeys) return false;
  return PROVIDER_ORDER.some((id) => Boolean(userApiKeys[id]?.trim()));
}

export function isHtmlPayload(bodyText: string): boolean {
  return /^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b)/i.test(bodyText) ||
    /<title>[\s\S]*?<\/title>/i.test(bodyText);
}

/**
 * Distinguishes a static host without /api backend (GitHub Pages nginx 405/404 HTML,
 * Netlify/Cloudflare SPA 200 index.html fallback) from a real JSON API error.
 */
export function isStaticHostResponse(
  status: number,
  contentType: string,
  bodyText: string,
): boolean {
  const ct = (contentType || '').toLowerCase();
  if (status === 405) return true;
  if (status === 404 && (ct.includes('text/html') || isHtmlPayload(bodyText))) {
    return true;
  }
  if (status >= 200 && status < 300 && (ct.includes('text/html') || isHtmlPayload(bodyText))) {
    return true;
  }
  return false;
}

export function stripHtmlToText(raw: string): string {
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface DirectAttempt {
  provider: DirectAiProviderId;
  model: string;
}

function sanitizeDirectProvider(value: unknown): DirectAiProviderId {
  if (value === 'gemini' || value === 'openrouter' || value === 'groq' || value === 'openai') {
    return value;
  }
  return 'gemini';
}

function normalizeModelId(provider: DirectAiProviderId, model: unknown, requireVision: boolean): string {
  const meta = DIRECT_PROVIDER_META[provider];
  const raw = typeof model === 'string' ? model.trim().replace(/^models\//, '') : '';
  // Auto-upgrade retired Groq model llama-3.3-70b-versatile (shut down Aug 2026)
  if (provider === 'groq' && raw === 'llama-3.3-70b-versatile') {
    return requireVision ? meta.visionModel : meta.defaultModel;
  }
  const chosen = raw || (requireVision ? meta.visionModel : meta.defaultModel);
  if (requireVision && meta.nonVisionModels.includes(chosen)) {
    return meta.visionModel;
  }
  return chosen;
}

export function buildDirectAttemptPlan(
  preferredProvider: DirectAiProviderId,
  preferredModel: unknown,
  userApiKeys: DirectUserApiKeyMap | undefined,
  requireVision = false,
): DirectAttempt[] {
  const attempts: DirectAttempt[] = [];
  const seen = new Set<string>();
  const push = (provider: DirectAiProviderId, model: string) => {
    if (!userApiKeys?.[provider]?.trim()) return;
    const key = `${provider}::${model}`;
    if (seen.has(key)) return;
    seen.add(key);
    attempts.push({ provider, model });
  };

  if (userApiKeys?.[preferredProvider]?.trim()) {
    const primaryModel = normalizeModelId(preferredProvider, preferredModel, requireVision);
    push(preferredProvider, primaryModel);

    // If Gemini primary model fails (e.g. 503/404), try Flash Lite fallback
    if (preferredProvider === 'gemini' && primaryModel !== 'gemini-3.5-flash-lite') {
      push('gemini', 'gemini-3.5-flash-lite');
    }
    // If Groq primary text model fails (e.g. 404/429), fall back to fast gpt-oss-20b
    if (preferredProvider === 'groq' && !requireVision && primaryModel !== 'openai/gpt-oss-20b') {
      push('groq', 'openai/gpt-oss-20b');
    }
    const meta = DIRECT_PROVIDER_META[preferredProvider];
    if (requireVision && primaryModel !== meta.visionModel) {
      push(preferredProvider, meta.visionModel);
    }
  }

  for (const fallbackProvider of PROVIDER_ORDER) {
    if (fallbackProvider === preferredProvider) continue;
    if (!userApiKeys?.[fallbackProvider]?.trim()) continue;
    const meta = DIRECT_PROVIDER_META[fallbackProvider];
    push(fallbackProvider, requireVision ? meta.visionModel : meta.defaultModel);
  }

  return attempts;
}

function formatDirectError(providerLabel: string, status: number, rawDetail: string): string {
  const cleanDetail = isHtmlPayload(rawDetail)
    ? stripHtmlToText(rawDetail).slice(0, 180)
    : rawDetail.slice(0, 320).trim();
  const lower = cleanDetail.toLowerCase();

  if (status === 401 || status === 403 || lower.includes('invalid api key') || lower.includes('api_key_invalid')) {
    return `API key ${providerLabel} tidak valid atau ditolak (${status}). Periksa kembali key Anda di Pengaturan.`;
  }
  if (status === 402 || /insufficient[_ ]?(?:balance|credits|funds|quota)/i.test(lower)) {
    return `Kredit/saldo ${providerLabel} tidak cukup (402). Di OpenRouter Anda bisa menekan "Muat Model" di Pengaturan lalu pilih model berakhiran :free.`;
  }
  if (status === 413 || /request too large|tokens per minute|payload too large/i.test(lower)) {
    return `Ukuran prompt terlalu besar untuk batas token ${providerLabel} (413). Gunakan naskah lebih ringkas atau beralih ke Gemini di Pengaturan.`;
  }
  if (status === 429 || lower.includes('rate limit') || lower.includes('quota')) {
    return `Kuota / batas permintaan ${providerLabel} terlampaui (429). Tunggu sebentar atau ganti model/penyedia di Pengaturan.`;
  }
  if (
    status === 404 ||
    /model not found|model_not_found|does not exist|decommissioned|no longer supported/i.test(lower)
  ) {
    return `Model ${providerLabel} tidak ditemukan atau sudah dihentikan (404). Buka Pengaturan lalu klik "Muat Model" untuk memilih model aktif.`;
  }
  if (status === 503 || status === 529 || lower.includes('overloaded')) {
    return `Server ${providerLabel} sedang padat (${status}). Coba lagi sebentar atau pilih penyedia lain di Pengaturan.`;
  }
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return `Waktu permintaan ke ${providerLabel} habis. Coba lagi atau gunakan model yang lebih cepat.`;
  }
  if (status === 0 || lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
    return `Browser gagal menghubungi ${providerLabel} langsung (periksa koneksi internet, pemblokir iklan/CORS, atau coba penyedia lain seperti Groq/Gemini).`;
  }
  return cleanDetail
    ? `${providerLabel} gagal (${status}): ${cleanDetail}`
    : `Permintaan ke ${providerLabel} gagal (${status}).`;
}

function extractApiErrorDetail(rawBody: string): string {
  if (!rawBody) return '';
  try {
    const parsed = JSON.parse(rawBody) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed?.error === 'string') return parsed.error;
    if (typeof parsed?.error?.message === 'string') return parsed.error.message;
    if (typeof parsed?.message === 'string') return parsed.message;
  } catch {
    // keep raw text
  }
  return rawBody;
}

function createTimedSignal(
  parentSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error('timeout'));
  }, timeoutMs);

  const onParentAbort = () => {
    controller.abort(parentSignal?.reason ?? new Error('aborted'));
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
    },
  };
}

class DirectProviderError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'DirectProviderError';
    this.status = status;
  }
}

async function callGeminiDirect(
  model: string,
  apiKey: string,
  req: {
    systemInstruction: string;
    prompt: string;
    images?: DirectAiImageInput[];
    timeoutMs: number;
  },
  fetchImpl: typeof fetch,
  parentSignal?: AbortSignal,
): Promise<string> {
  const meta = DIRECT_PROVIDER_META.gemini;
  const url = `${meta.endpoint}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const parts: Array<Record<string, unknown>> = [];

  if (req.images && req.images.length > 0) {
    for (const img of req.images) {
      parts.push({
        text: `Gambar tangkapan adegan ke-${img.shotIndex + 1} (shot index ${img.shotIndex}, tengah durasi shot):`,
      });
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data,
        },
      });
    }
  }
  parts.push({ text: req.prompt });

  const { signal, cleanup } = createTimedSignal(parentSignal, req.timeoutMs);
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: req.systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
      signal,
    });
  } catch (err) {
    if (parentSignal?.aborted) throw err;
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new DirectProviderError(0, formatDirectError(meta.label, 0, rawMsg));
  } finally {
    cleanup();
  }

  if (!response.ok) {
    const rawBody = await response.text().catch(() => '');
    const detail = extractApiErrorDetail(rawBody);
    throw new DirectProviderError(
      response.status,
      formatDirectError(meta.label, response.status, detail),
    );
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = (payload.candidates?.[0]?.content?.parts ?? [])
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('');

  if (!text.trim()) {
    throw new DirectProviderError(502, 'Gemini tidak mengembalikan teks JSON.');
  }
  return text;
}

async function callOpenAICompatibleDirect(
  provider: Exclude<DirectAiProviderId, 'gemini'>,
  model: string,
  apiKey: string,
  req: {
    systemInstruction: string;
    prompt: string;
    images?: DirectAiImageInput[];
    timeoutMs: number;
  },
  fetchImpl: typeof fetch,
  parentSignal?: AbortSignal,
): Promise<string> {
  const meta = DIRECT_PROVIDER_META[provider];
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  if (provider === 'openrouter') {
    if (typeof window !== 'undefined' && window.location?.origin) {
      headers['HTTP-Referer'] = window.location.origin;
    }
    headers['X-Title'] = 'UsupStudioRendering';
  }

  const hasImages = Boolean(req.images && req.images.length > 0);
  const userContent = hasImages
    ? [
        ...req.images!.flatMap((img) => [
          {
            type: 'text',
            text: `Gambar tangkapan adegan ke-${img.shotIndex + 1} (shot index ${img.shotIndex}, tengah durasi shot):`,
          },
          {
            type: 'image_url',
            image_url: {
              url: `data:${img.mimeType};base64,${img.data}`,
            },
          },
        ]),
        { type: 'text', text: req.prompt },
      ]
    : req.prompt;

  const sendRequest = async (includeJsonFormat: boolean): Promise<Response> => {
    const { signal, cleanup } = createTimedSignal(parentSignal, req.timeoutMs);
    const bodyObj: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: req.systemInstruction },
        { role: 'user', content: userContent },
      ],
    };
    if (includeJsonFormat) {
      bodyObj.response_format = { type: 'json_object' };
    }
    try {
      return await fetchImpl(meta.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyObj),
        signal,
      });
    } finally {
      cleanup();
    }
  };

  let response: Response;
  try {
    response = await sendRequest(true);
    // Some vision/reasoning models reject response_format json_object or fail strict json_validate_failed; retry once without it.
    if (response.status === 400) {
      const firstBody = await response.clone().text().catch(() => '');
      if (
        /response_format|json_object|json mode|structured|json_validate_failed|failed to validate json|failed_generation/i.test(
          firstBody,
        )
      ) {
        response = await sendRequest(false);
      }
    }
  } catch (err) {
    if (parentSignal?.aborted) throw err;
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new DirectProviderError(0, formatDirectError(meta.label, 0, rawMsg));
  }

  if (!response.ok) {
    const rawBody = await response.text().catch(() => '');
    const detail = extractApiErrorDetail(rawBody);
    throw new DirectProviderError(
      response.status,
      formatDirectError(meta.label, response.status, detail),
    );
  }

  const payload = (await response.json()) as {
    choices?: Array<{
      finish_reason?: string;
      message?: { content?: string | Array<{ type?: string; text?: string }> };
    }>;
  };
  const firstChoice = payload?.choices?.[0];
  const rawContent = firstChoice?.message?.content;
  const text =
    typeof rawContent === 'string'
      ? rawContent
      : Array.isArray(rawContent)
        ? rawContent
            .map((part) => (typeof part?.text === 'string' ? part.text : ''))
            .join('')
        : '';
  if (!text.trim()) {
    if (firstChoice?.finish_reason === 'length') {
      throw new DirectProviderError(
        502,
        `Output ${meta.label} terpotong karena batas token. Coba naskah lebih ringkas atau pilih Gemini di Pengaturan.`,
      );
    }
    throw new DirectProviderError(502, `${meta.label} tidak mengembalikan teks JSON.`);
  }
  return text;
}

async function invokeDirectWithFallback(options: {
  preferredProvider: DirectAiProviderId;
  preferredModel?: unknown;
  userApiKeys?: DirectUserApiKeyMap;
  requireVision?: boolean;
  systemInstruction: string;
  prompt: string;
  images?: DirectAiImageInput[];
  timeoutMs?: number;
  fetchImpl: typeof fetch;
  signal?: AbortSignal;
}): Promise<DirectAiSuccessPayload> {
  const attempts = buildDirectAttemptPlan(
    options.preferredProvider,
    options.preferredModel,
    options.userApiKeys,
    Boolean(options.requireVision),
  );

  if (attempts.length === 0) {
    throw new DirectProviderError(503, STATIC_HOST_NO_KEY_MESSAGE);
  }

  const trail: DirectFallbackTrailItem[] = [];
  let lastError: DirectProviderError | null = null;
  const timeoutMs = options.timeoutMs ?? 80_000;

  for (const attempt of attempts) {
    const apiKey = options.userApiKeys?.[attempt.provider]?.trim() ?? '';
    if (!apiKey) continue;
    try {
      const text =
        attempt.provider === 'gemini'
          ? await callGeminiDirect(
              attempt.model,
              apiKey,
              {
                systemInstruction: options.systemInstruction,
                prompt: options.prompt,
                images: options.images,
                timeoutMs,
              },
              options.fetchImpl,
              options.signal,
            )
          : await callOpenAICompatibleDirect(
              attempt.provider,
              attempt.model,
              apiKey,
              {
                systemInstruction: options.systemInstruction,
                prompt: options.prompt,
                images: options.images,
                timeoutMs,
              },
              options.fetchImpl,
              options.signal,
            );

      return {
        text,
        providerUsed: attempt.provider,
        providerLabel: DIRECT_PROVIDER_META[attempt.provider].label,
        modelUsed: attempt.model,
        fallbackTrail: trail,
        directBrowser: true,
      };
    } catch (err) {
      if (options.signal?.aborted) {
        throw err;
      }
      const status = err instanceof DirectProviderError ? err.status : 0;
      const reason = err instanceof Error ? err.message : String(err);
      lastError = err instanceof DirectProviderError ? err : new DirectProviderError(status, reason);
      trail.push({
        provider: attempt.provider,
        model: attempt.model,
        status: status || undefined,
        reason,
      });
    }
  }

  throw lastError ?? new DirectProviderError(503, STATIC_HOST_NO_KEY_MESSAGE);
}

async function loadPanduanJsonBrowser(override?: string): Promise<string> {
  if (typeof override === 'string') return override;
  if (cachedPanduanJson !== null) return cachedPanduanJson;
  try {
    const mod = (await import('../../PANDUAN_JSON.md?raw')) as { default?: string };
    cachedPanduanJson = typeof mod?.default === 'string' ? mod.default : '';
  } catch {
    cachedPanduanJson = '';
  }
  return cachedPanduanJson;
}

function parseImagesArray(raw: unknown): DirectAiImageInput[] {
  if (!Array.isArray(raw)) return [];
  const out: DirectAiImageInput[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const shotIndex =
      typeof rec.shotIndex === 'number' && Number.isFinite(rec.shotIndex)
        ? Math.max(0, Math.floor(rec.shotIndex))
        : out.length;
    const mimeType =
      typeof rec.mimeType === 'string' && /^image\/(png|jpeg|webp)$/i.test(rec.mimeType)
        ? rec.mimeType
        : 'image/png';
    const data = typeof rec.data === 'string' ? rec.data.trim() : '';
    if (data) out.push({ shotIndex, mimeType, data });
  }
  return out;
}

function parseSkillRef(raw: unknown): { name: string; skillMd: string; sampleJson: string } | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const rec = raw as Record<string, unknown>;
  const skillMd = typeof rec.skillMd === 'string' ? rec.skillMd.trim().slice(0, 120_000) : '';
  const sampleJson = typeof rec.sampleJson === 'string' ? rec.sampleJson.trim().slice(0, 120_000) : '';
  const name =
    typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim().slice(0, 80) : 'Skill Kustom';
  if (!skillMd || !sampleJson) return undefined;
  return { name, skillMd, sampleJson };
}

export async function dispatchStaticAiEndpoint(
  endpoint: string,
  body: Record<string, unknown>,
  userApiKeys: DirectUserApiKeyMap | undefined,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  options?: { panduanJsonOverride?: string },
): Promise<
  | { ok: true; payload: DirectAiSuccessPayload }
  | { ok: false; aborted: boolean; message: string }
> {
  if (!hasAnyUserApiKey(userApiKeys)) {
    return {
      ok: false,
      aborted: false,
      message: STATIC_HOST_NO_KEY_MESSAGE,
    };
  }

  const preferredProvider = sanitizeDirectProvider(body.provider);
  const preferredModel = body.model;
  const script = typeof body.script === 'string' ? body.script.trim() : '';

  const buildEndpointRequest = async (compact: boolean): Promise<{
    ok: true;
    systemInstruction: string;
    prompt: string;
    images?: DirectAiImageInput[];
    requireVision: boolean;
    timeoutMs: number;
  } | { ok: false; message: string }> => {
    let systemInstruction = '';
    let prompt = '';
    let images: DirectAiImageInput[] | undefined;
    let requireVision = false;
    let timeoutMs = 80_000;

    if (endpoint === '/api/ai/plan') {
      if (!script) {
        return { ok: false, message: 'Kotak Naskah masih kosong. Tulis alur cerita terlebih dahulu.' };
      }
      systemInstruction = buildPlanSystemInstruction();
      prompt = buildPlanPrompt(compact ? script.slice(0, 3500) : script);
    } else if (endpoint === '/api/ai/generate' || endpoint === '/api/gemini/generate') {
      if (!script) {
        return { ok: false, message: 'Kotak Naskah masih kosong. Tulis alur cerita terlebih dahulu.' };
      }
      const skillContext = parseSkillRef(body.skillContext);
      const scenePlan =
        typeof body.scenePlan === 'string' && body.scenePlan.trim()
          ? compact
            ? body.scenePlan.slice(0, 4000)
            : body.scenePlan
          : undefined;

      prompt = skillContext
        ? scenePlan
          ? buildAutoJsonWithStudyPrompt(compact ? script.slice(0, 3500) : script, scenePlan)
          : buildSkillJsonPrompt(compact ? script.slice(0, 3500) : script)
        : buildJsonInitialPrompt(compact ? script.slice(0, 3500) : script, scenePlan);

      if (
        typeof body.previousJson === 'string' &&
        body.previousJson.trim() &&
        typeof body.validationError === 'object' &&
        body.validationError !== null
      ) {
        const errObj = body.validationError as Record<string, unknown>;
        const location = typeof errObj.location === 'string' ? errObj.location : 'JSON';
        const message = typeof errObj.message === 'string' ? errObj.message : 'Format JSON tidak valid.';
        const snippet = typeof errObj.snippet === 'string' ? errObj.snippet : undefined;
        const repairAttempt = typeof body.repairAttempt === 'number' ? body.repairAttempt : 1;
        const maxRepairs = typeof body.maxRepairs === 'number' ? body.maxRepairs : 3;
        const prevJson = compact ? body.previousJson.slice(0, 6000) : body.previousJson;
        const safeScript = compact ? script.slice(0, 3500) : script;
        prompt = skillContext
          ? buildSkillRepairPrompt(safeScript, prevJson, { location, message }, repairAttempt, maxRepairs)
          : buildJsonRepairPrompt(safeScript, prevJson, { location, message, snippet }, repairAttempt, maxRepairs);
      }

      if (skillContext) {
        systemInstruction = buildSkillJsonSystemInstruction(
          skillContext.name,
          compact ? skillContext.skillMd.slice(0, 2800) : skillContext.skillMd,
          compact ? skillContext.sampleJson.slice(0, 2800) : skillContext.sampleJson,
        );
      } else {
        const panduanJson = compact ? '' : await loadPanduanJsonBrowser(options?.panduanJsonOverride);
        systemInstruction = buildJsonSystemInstruction(panduanJson, compact);
      }
      timeoutMs = 95_000;
    } else if (endpoint === '/api/ai/review') {
      const currentJson = typeof body.currentJson === 'string' ? body.currentJson.trim() : '';
      images = parseImagesArray(body.images);
      if (!script || !currentJson || images.length === 0) {
        return { ok: false, message: 'Data pemeriksaan visual tidak lengkap.' };
      }
      const panduanJson = compact ? '' : await loadPanduanJsonBrowser(options?.panduanJsonOverride);
      const scenePlan =
        typeof body.scenePlan === 'string' && body.scenePlan.trim()
          ? compact
            ? body.scenePlan.slice(0, 2500)
            : body.scenePlan
          : undefined;
      const round = typeof body.round === 'number' ? body.round : 1;
      const maxRounds = typeof body.maxRounds === 'number' ? body.maxRounds : 2;
      systemInstruction = buildReviewSystemInstruction(panduanJson, compact);
      prompt = buildReviewPrompt(
        compact ? script.slice(0, 2500) : script,
        compact ? currentJson.slice(0, 6000) : currentJson,
        scenePlan,
        round,
        maxRounds,
      );
      requireVision = true;
      timeoutMs = 110_000;
    } else if (endpoint === '/api/ai/auto/study') {
      if (!script) {
        return { ok: false, message: 'Kotak Naskah masih kosong. Tempel naskah cerita terlebih dahulu.' };
      }
      systemInstruction = buildAutoStudySystemInstruction();
      const reused = parseSkillRef(body.reusedSkill);
      prompt = buildAutoStudyPrompt(
        compact ? script.slice(0, 4000) : script,
        reused && compact
          ? {
              name: reused.name,
              skillMd: reused.skillMd.slice(0, 2500),
              sampleJson: reused.sampleJson.slice(0, 2500),
            }
          : reused,
      );
      timeoutMs = 75_000;
    } else if (endpoint === '/api/ai/auto/create-skill') {
      const studyJson = typeof body.studyJson === 'string' ? body.studyJson.trim() : '';
      if (!script || !studyJson) {
        return { ok: false, message: 'Naskah dan hasil studi tahap 1 wajib tersedia.' };
      }
      systemInstruction = buildAutoSkillSystemInstruction(BEBAS_SKILL_TEMPLATE, compact);
      prompt = buildAutoSkillPrompt(script, studyJson, compact);
      timeoutMs = 110_000;
    } else if (endpoint === '/api/ai/auto/review') {
      const currentJson = typeof body.currentJson === 'string' ? body.currentJson.trim() : '';
      const currentEngineJs = typeof body.currentEngineJs === 'string' ? body.currentEngineJs.trim() : '';
      const studyJson = typeof body.studyJson === 'string' ? body.studyJson : '';
      const skillMd = typeof body.skillMd === 'string' ? body.skillMd : '';
      images = parseImagesArray(body.images);
      if (!script || !currentJson || !currentEngineJs || images.length === 0) {
        return { ok: false, message: 'Data tangkapan layar sandbox untuk pemeriksaan visual tidak lengkap.' };
      }
      const round = typeof body.round === 'number' ? body.round : 1;
      const maxRounds = typeof body.maxRounds === 'number' ? body.maxRounds : 3;
      systemInstruction = buildAutoReviewSystemInstruction();
      prompt = buildAutoReviewPrompt(
        script,
        studyJson,
        skillMd,
        currentJson,
        currentEngineJs,
        round,
        maxRounds,
        compact,
      );
      requireVision = true;
      timeoutMs = 110_000;
    } else if (endpoint === '/api/ai/auto/revise') {
      const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
      const currentJson = typeof body.currentJson === 'string' ? body.currentJson.trim() : '';
      const currentEngineJs = typeof body.currentEngineJs === 'string' ? body.currentEngineJs.trim() : '';
      const studyJson = typeof body.studyJson === 'string' ? body.studyJson : '';
      const skillMd = typeof body.skillMd === 'string' ? body.skillMd : '';
      if (!instruction || !currentJson || !currentEngineJs) {
        return { ok: false, message: 'Instruksi revisi atau data proyek aktif belum lengkap.' };
      }
      systemInstruction = buildAutoRevisionSystemInstruction();
      prompt = buildAutoRevisionPrompt(instruction, script, studyJson, skillMd, currentJson, currentEngineJs, compact);
      timeoutMs = 110_000;
    } else if (endpoint === '/api/ai/vo-script') {
      if (!script) {
        return { ok: false, message: 'Kotak Naskah utama masih kosong. Tulis atau tempel naskah terlebih dahulu.' };
      }
      const studyJson = typeof body.studyJson === 'string' ? (compact ? body.studyJson.slice(0, 3000) : body.studyJson) : undefined;
      const storyJson = typeof body.storyJson === 'string' ? (compact ? body.storyJson.slice(0, 4000) : body.storyJson) : undefined;
      const voiceStyle = typeof body.voiceStyle === 'string' ? body.voiceStyle.trim().slice(0, 32) : 'auto';
      const voMode = body.voMode === 'dialog' ? 'dialog' : 'narasi';
      systemInstruction = buildVoScriptSystemInstruction();
      prompt = buildVoScriptPrompt(compact ? script.slice(0, 4000) : script, {
        studyJson,
        storyJson,
        voiceStyle,
        voMode,
      });
      timeoutMs = 75_000;
    } else {
      return { ok: false, message: STATIC_HOST_NO_KEY_MESSAGE };
    }

    return { ok: true, systemInstruction, prompt, images, requireVision, timeoutMs };
  };

  try {
    const startCompact = preferredProvider === 'groq';
    const firstBuilt = await buildEndpointRequest(startCompact);
    if (!firstBuilt.ok) {
      return { ok: false, aborted: false, message: firstBuilt.message };
    }

    try {
      const payload = await invokeDirectWithFallback({
        preferredProvider,
        preferredModel,
        userApiKeys,
        requireVision: firstBuilt.requireVision,
        systemInstruction: firstBuilt.systemInstruction,
        prompt: firstBuilt.prompt,
        images: firstBuilt.images,
        timeoutMs: firstBuilt.timeoutMs,
        fetchImpl,
        signal,
      });
      return { ok: true, payload };
    } catch (firstErr) {
      if (
        !startCompact &&
        firstErr instanceof DirectProviderError &&
        firstErr.status === 413 &&
        !signal?.aborted
      ) {
        const compactBuilt = await buildEndpointRequest(true);
        if (!compactBuilt.ok) throw firstErr;
        const payload = await invokeDirectWithFallback({
          preferredProvider,
          preferredModel,
          userApiKeys,
          requireVision: compactBuilt.requireVision,
          systemInstruction: compactBuilt.systemInstruction,
          prompt: compactBuilt.prompt,
          images: compactBuilt.images,
          timeoutMs: compactBuilt.timeoutMs,
          fetchImpl,
          signal,
        });
        return { ok: true, payload };
      }
      throw firstErr;
    }
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      return { ok: false, aborted: true, message: 'Proses dibatalkan.' };
    }
    return {
      ok: false,
      aborted: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function listGeminiModelsDirect(
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<{ ok: true; models: DirectModelOption[] } | { ok: false; message: string }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return { ok: false, message: 'Isi API key Gemini terlebih dahulu untuk memuat daftar model.' };
  }

  try {
    const response = await fetchImpl(
      `${DIRECT_PROVIDER_META.gemini.endpoint}?key=${encodeURIComponent(cleanKey)}`,
      { method: 'GET', signal },
    );
    if (!response.ok) {
      const rawBody = await response.text().catch(() => '');
      return {
        ok: false,
        message: formatDirectError('Gemini', response.status, extractApiErrorDetail(rawBody)),
      };
    }
    const payload = (await response.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        description?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const seen = new Set<string>();
    const models: DirectModelOption[] = [];
    for (const item of payload.models ?? []) {
      const methods = item.supportedGenerationMethods ?? [];
      if (!methods.includes('generateContent')) continue;
      const id = (item.name ?? '').replace(/^models\//, '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      models.push({
        id,
        label: item.displayName?.trim() || id,
        description: item.description?.trim() || 'Model Gemini aktif untuk akun Anda.',
        supportsVision: true,
      });
      if (models.length >= 100) break;
    }
    if (models.length === 0) {
      return { ok: false, message: 'Tidak ada model teks Gemini yang ditemukan untuk API key ini.' };
    }
    return { ok: true, models };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: formatDirectError('Gemini', 0, rawMsg) };
  }
}

const OPENAI_MODELS_ENDPOINTS: Record<Exclude<DirectAiProviderId, 'gemini'>, string> = {
  groq: 'https://api.groq.com/openai/v1/models',
  openrouter: 'https://openrouter.ai/api/v1/models',
  openai: 'https://api.openai.com/v1/models',
};

const EXCLUDE_OPENAI_MODEL_RE =
  /(whisper|embed|tts|transcribe|moderation|dall-e|sora|audio|guard|rerank|realtime|search|babbage|davinci)/i;

export async function listProviderModelsDirect(
  provider: DirectAiProviderId,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<{ ok: true; models: DirectModelOption[] } | { ok: false; message: string }> {
  if (provider === 'gemini') {
    return listGeminiModelsDirect(apiKey, fetchImpl, signal);
  }
  const meta = DIRECT_PROVIDER_META[provider];
  const cleanKey = apiKey.trim();
  if (!cleanKey && provider !== 'openrouter') {
    return {
      ok: false,
      message: `Isi API key ${meta.label} terlebih dahulu untuk memuat daftar model.`,
    };
  }

  const headers: Record<string, string> = {};
  if (cleanKey) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }
  if (provider === 'openrouter') {
    if (typeof window !== 'undefined' && window.location?.origin) {
      headers['HTTP-Referer'] = window.location.origin;
    }
    headers['X-Title'] = 'UsupStudioRendering';
  }

  try {
    const response = await fetchImpl(OPENAI_MODELS_ENDPOINTS[provider], {
      method: 'GET',
      headers,
      signal,
    });
    if (!response.ok) {
      const rawBody = await response.text().catch(() => '');
      return {
        ok: false,
        message: formatDirectError(meta.label, response.status, extractApiErrorDetail(rawBody)),
      };
    }
    const payload = (await response.json()) as {
      data?: Array<{
        id?: string;
        name?: string;
        description?: string;
        active?: boolean;
        pricing?: { prompt?: string; completion?: string };
        architecture?: { modality?: string };
      }>;
    };
    const rawItems = Array.isArray(payload.data) ? payload.data : [];
    const seen = new Set<string>();
    const models: DirectModelOption[] = [];

    for (const item of rawItems) {
      const id = (item.id ?? '').trim();
      if (!id || seen.has(id)) continue;
      if (item.active === false) continue;
      if (EXCLUDE_OPENAI_MODEL_RE.test(id)) continue;
      seen.add(id);

      const isFree =
        id.endsWith(':free') ||
        (item.pricing?.prompt === '0' && item.pricing?.completion === '0');
      const supportsVision =
        /vision|scout|maverick|gpt-4o|gpt-4\.1|gemini|claude|llava|pixtral|qwen.*vl/i.test(id) ||
        Boolean(item.architecture?.modality?.includes('image'));
      const baseLabel = item.name?.trim() || id;
      models.push({
        id,
        label: isFree && !baseLabel.toLowerCase().includes('free') ? `${baseLabel} (Gratis)` : baseLabel,
        description:
          item.description?.trim().slice(0, 110) ||
          (isFree ? 'Model gratis aktif.' : `Model aktif di ${meta.label}.`),
        supportsVision,
      });
    }

    // Put OpenRouter :free models & Groq gpt-oss / vision models at the top for easy discovery
    models.sort((a, b) => {
      const score = (m: DirectModelOption) => {
        if (provider === 'openrouter' && (m.id.endsWith(':free') || m.label.includes('(Gratis)'))) return 0;
        if (provider === 'groq' && m.id === 'openai/gpt-oss-120b') return 0;
        if (provider === 'groq' && m.id === 'openai/gpt-oss-20b') return 1;
        if (provider === 'groq' && m.supportsVision) return 2;
        if (provider === 'openai' && m.id === 'gpt-4o-mini') return 0;
        if (provider === 'openai' && m.id === 'gpt-4o') return 1;
        return 5;
      };
      return score(a) - score(b) || a.id.localeCompare(b.id);
    });

    const capped = models.slice(0, 120);
    if (capped.length === 0) {
      return {
        ok: false,
        message: `Tidak ada model teks aktif yang ditemukan di ${meta.label}.`,
      };
    }
    return { ok: true, models: capped };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: formatDirectError(meta.label, 0, rawMsg) };
  }
}
