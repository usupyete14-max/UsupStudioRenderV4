import { GoogleGenAI } from '@google/genai';

export type AiProviderId = 'gemini' | 'openrouter' | 'groq' | 'openai';

export const AI_PROVIDER_IDS: readonly AiProviderId[] = [
  'gemini',
  'openrouter',
  'groq',
  'openai',
];

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const MODEL_ID_RE = /^[a-zA-Z0-9._/:+-]+$/;

export interface AiModelInfo {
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
  models: readonly AiModelInfo[];
  envVarName: string;
}

interface ProviderStaticConfig {
  id: AiProviderId;
  label: string;
  envVarName: string;
  defaultModel: string;
  visionModel: string;
  endpoint: string;
  supportsVision: boolean;
  models: readonly AiModelInfo[];
}

const PROVIDER_CONFIGS: readonly ProviderStaticConfig[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    envVarName: 'GEMINI_API_KEY',
    defaultModel: DEFAULT_GEMINI_MODEL,
    visionModel: DEFAULT_GEMINI_MODEL,
    endpoint: '',
    supportsVision: true,
    models: [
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
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    envVarName: 'OPENROUTER_API_KEY',
    defaultModel: 'openai/gpt-4o-mini',
    visionModel: 'openai/gpt-4o-mini',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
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
  },
  {
    id: 'groq',
    label: 'Groq',
    envVarName: 'GROQ_API_KEY',
    defaultModel: 'openai/gpt-oss-120b',
    visionModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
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
  },
  {
    id: 'openai',
    label: 'OpenAI',
    envVarName: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    endpoint: 'https://api.openai.com/v1/chat/completions',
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
  },
];

export interface EnvLike {
  [key: string]: string | undefined;
}

export interface FallbackAttempt {
  provider: AiProviderId;
  model: string;
}

export interface FallbackTrailItem {
  provider: AiProviderId;
  model: string;
  status?: number;
  reason: string;
}

export interface AiImageInput {
  shotIndex: number;
  mimeType: string;
  data: string;
}

export interface AiCallRequest {
  systemInstruction: string;
  prompt: string;
  images?: AiImageInput[];
  timeoutMs?: number;
}

export interface AiCallSuccess {
  text: string;
  providerUsed: AiProviderId;
  providerLabel: string;
  modelUsed: string;
  fallbackTrail: FallbackTrailItem[];
}

export class AiProviderError extends Error {
  status: number;
  provider: AiProviderId;

  constructor(provider: AiProviderId, status: number, message: string) {
    super(message);
    this.name = 'AiProviderError';
    this.provider = provider;
    this.status = status;
  }
}

export function getProviderConfig(id: AiProviderId): ProviderStaticConfig {
  return PROVIDER_CONFIGS.find((cfg) => cfg.id === id) ?? PROVIDER_CONFIGS[0];
}

export function isValidProviderId(value: unknown): value is AiProviderId {
  return typeof value === 'string' && (AI_PROVIDER_IDS as readonly string[]).includes(value);
}

export function sanitizeProviderId(value: unknown): AiProviderId {
  return isValidProviderId(value) ? value : 'gemini';
}

export function sanitizeModelIdForProvider(
  provider: AiProviderId,
  value: unknown,
  requireVision = false,
): string {
  const cfg = getProviderConfig(provider);
  const fallback = requireVision ? cfg.visionModel : cfg.defaultModel;
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim().replace(/^models\//, '');
  if (!trimmed || trimmed.length > 100 || !MODEL_ID_RE.test(trimmed)) {
    return fallback;
  }
  // Auto-upgrade retired Groq model llama-3.3-70b-versatile (shut down Aug 2026) to active replacement
  if (provider === 'groq' && trimmed === 'llama-3.3-70b-versatile') {
    return requireVision ? cfg.visionModel : cfg.defaultModel;
  }
  // If vision is required on Groq and caller picked a text-only model, upgrade to visionModel
  if (
    requireVision &&
    provider === 'groq' &&
    (trimmed === 'openai/gpt-oss-120b' || trimmed === 'openai/gpt-oss-20b')
  ) {
    return cfg.visionModel;
  }
  if (
    requireVision &&
    provider === 'openrouter' &&
    trimmed === 'meta-llama/llama-3.3-70b-instruct'
  ) {
    return cfg.visionModel;
  }
  return trimmed;
}

export function isProviderConfigured(id: AiProviderId, env: EnvLike = process.env): boolean {
  const cfg = getProviderConfig(id);
  return Boolean(env[cfg.envVarName]?.trim());
}

export function listProvidersWithStatus(env: EnvLike = process.env): AiProviderInfo[] {
  return PROVIDER_CONFIGS.map((cfg) => ({
    id: cfg.id,
    label: cfg.label,
    configured: Boolean(env[cfg.envVarName]?.trim()),
    defaultModel: cfg.defaultModel,
    visionModel: cfg.visionModel,
    supportsVision: cfg.supportsVision,
    models: cfg.models,
    envVarName: cfg.envVarName,
  }));
}

export type UserApiKeyMap = Partial<Record<AiProviderId, string>>;

export function sanitizeUserApiKeys(raw: unknown): UserApiKeyMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {};
  }
  const rec = raw as Record<string, unknown>;
  const cleaned: UserApiKeyMap = {};
  for (const id of AI_PROVIDER_IDS) {
    const val = rec[id];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.length > 0 && trimmed.length <= 512 && /^[\x21-\x7E]+$/.test(trimmed)) {
        cleaned[id] = trimmed;
      }
    }
  }
  return cleaned;
}

export function mergeEnvWithUserKeys(baseEnv: EnvLike, userKeys: UserApiKeyMap): EnvLike {
  const merged: EnvLike = { ...baseEnv };
  for (const cfg of PROVIDER_CONFIGS) {
    const override = userKeys[cfg.id];
    if (override) {
      merged[cfg.envVarName] = override;
    }
  }
  return merged;
}

export function buildAttemptPlan(
  preferredProvider: AiProviderId,
  preferredModel: unknown,
  env: EnvLike = process.env,
  requireVision = false,
): FallbackAttempt[] {
  const attempts: FallbackAttempt[] = [];
  const seen = new Set<string>();

  const pushUnique = (provider: AiProviderId, model: string) => {
    const key = `${provider}::${model}`;
    if (!seen.has(key)) {
      seen.add(key);
      attempts.push({ provider, model });
    }
  };

  const orderedProviders: AiProviderId[] = [
    preferredProvider,
    ...AI_PROVIDER_IDS.filter((id) => id !== preferredProvider),
  ];

  for (const provider of orderedProviders) {
    if (!isProviderConfigured(provider, env)) continue;
    const cfg = getProviderConfig(provider);
    const chosenModel =
      provider === preferredProvider
        ? sanitizeModelIdForProvider(provider, preferredModel, requireVision)
        : requireVision
          ? cfg.visionModel
          : cfg.defaultModel;

    pushUnique(provider, chosenModel);

    // For Gemini, always add fast flash-lite fallback when user picked a heavier/high-demand model (e.g. gemini-helium)
    if (provider === 'gemini' && chosenModel !== DEFAULT_GEMINI_MODEL) {
      pushUnique('gemini', DEFAULT_GEMINI_MODEL);
    }
    // For Groq, add fast gpt-oss-20b fallback when not requiring vision
    if (provider === 'groq' && !requireVision && chosenModel !== 'openai/gpt-oss-20b') {
      pushUnique('groq', 'openai/gpt-oss-20b');
    }
  }

  return attempts;
}

export function formatUpstreamError(
  provider: AiProviderId,
  status: number,
  rawMessage: string,
): { status: number; message: string } {
  const label = getProviderConfig(provider).label;
  const cleanMsg = (rawMessage || '').trim();

  if (status === 503 || /UNAVAILABLE|high demand|overloaded/i.test(cleanMsg)) {
    return {
      status: 503,
      message: `${label} sedang padat/sibuk sementara (503). Coba lagi beberapa saat atau gunakan model/AI lain.`,
    };
  }
  if (status === 402 || /insufficient[_ ]?(?:balance|credits|funds|quota)/i.test(cleanMsg)) {
    return {
      status: 402,
      message: `Kredit/saldo ${label} tidak cukup (402). Di OpenRouter Anda bisa menekan "Muat Model" di Pengaturan lalu pilih model berakhiran :free.`,
    };
  }
  if (status === 413 || /request too large|tokens per minute|payload too large/i.test(cleanMsg)) {
    return {
      status: 413,
      message: `Ukuran prompt terlalu besar untuk batas token ${label} (413). Gunakan naskah lebih ringkas atau beralih ke Gemini di Pengaturan.`,
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|rate[_ ]?limit|quota/i.test(cleanMsg)) {
    return {
      status: 429,
      message: `Kuota/batas permintaan ${label} terlampaui (429). Tunggu sebentar atau ganti model/penyedia di Pengaturan.`,
    };
  }
  if (status === 401 || status === 403 || /PERMISSION_DENIED|UNAUTHORIZED|invalid_api_key/i.test(cleanMsg)) {
    return {
      status: status === 401 ? 401 : 403,
      message: `API key ${label} tidak valid atau akses ditolak (${status}). Periksa kembali key Anda di Pengaturan.`,
    };
  }
  if (status === 400 && /api[_ ]?key/i.test(cleanMsg)) {
    return {
      status: 400,
      message: `API key ${label} tidak valid. Periksa kembali key Anda di Pengaturan.`,
    };
  }
  if (status === 404 || /NOT_FOUND|decommissioned|no longer supported|model_not_found/i.test(cleanMsg)) {
    return {
      status: 404,
      message: `Model ${label} tidak ditemukan atau sudah dihentikan (404). Buka Pengaturan lalu klik "Muat Model" untuk memilih model aktif.`,
    };
  }
  const safeStatus = status >= 400 && status <= 599 ? status : 500;
  return {
    status: safeStatus,
    message: cleanMsg
      ? `${label} mengembalikan error (${safeStatus}): ${cleanMsg.slice(0, 220)}`
      : `${label} mengembalikan error (${safeStatus}).`,
  };
}

function extractInteractionText(interaction: unknown): string {
  if (typeof interaction !== 'object' || interaction === null) {
    return '';
  }
  const data = interaction as Record<string, unknown>;

  if (typeof data.output_text === 'string' && data.output_text.trim().length > 0) {
    return data.output_text;
  }

  if (Array.isArray(data.steps)) {
    for (let i = data.steps.length - 1; i >= 0; i--) {
      const step = data.steps[i] as Record<string, unknown> | null;
      if (!step || typeof step !== 'object') continue;
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        const texts = step.content
          .filter(
            (block): block is { type: string; text: string } =>
              typeof block === 'object' &&
              block !== null &&
              (block as Record<string, unknown>).type === 'text' &&
              typeof (block as Record<string, unknown>).text === 'string',
          )
          .map((block) => block.text);
        if (texts.length > 0) {
          return texts.join('');
        }
      }
    }
  }

  return '';
}

function getErrorStatus(err: unknown): number {
  if (err instanceof AiProviderError) return err.status;
  if (typeof err === 'object' && err !== null) {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === 'number') return rec.status;
    if (typeof rec.statusCode === 'number') return rec.statusCode;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/\b503\b|UNAVAILABLE|high demand/i.test(msg)) return 503;
  if (/\b429\b|RESOURCE_EXHAUSTED|rate[_ ]?limit/i.test(msg)) return 429;
  if (/\b404\b|NOT_FOUND/i.test(msg)) return 404;
  if (/\b401\b/i.test(msg)) return 401;
  if (/\b403\b|PERMISSION_DENIED/i.test(msg)) return 403;
  if (/timeout|aborted/i.test(msg)) return 504;
  return 500;
}

export function getGeminiClient(
  env: EnvLike = process.env,
  timeoutMs = 55_000,
): GoogleGenAI | null {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: timeoutMs,
    },
  });
}

async function callGemini(
  model: string,
  req: AiCallRequest,
  env: EnvLike,
): Promise<string> {
  const ai = getGeminiClient(env, req.timeoutMs ?? 55_000);
  if (!ai) {
    throw new AiProviderError(
      'gemini',
      503,
      'API key Gemini belum dikonfigurasi di Settings > Secrets.',
    );
  }

  const hasImages = Boolean(req.images && req.images.length > 0);
  const input = hasImages
    ? [
        ...req.images!.flatMap((img) => [
          {
            type: 'text' as const,
            text: `Gambar tangkapan adegan ke-${img.shotIndex + 1} (shot index ${img.shotIndex}, tengah durasi shot):`,
          },
          {
            type: 'image' as const,
            mime_type: img.mimeType,
            data: img.data,
          },
        ]),
        {
          type: 'text' as const,
          text: req.prompt,
        },
      ]
    : req.prompt;

  try {
    const interaction = await ai.interactions.create({
      model,
      system_instruction: req.systemInstruction,
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
    });
    const text = extractInteractionText(interaction);
    if (!text.trim()) {
      throw new AiProviderError(
        'gemini',
        502,
        'Gemini tidak mengembalikan teks JSON.',
      );
    }
    return text;
  } catch (err) {
    if (err instanceof AiProviderError) throw err;
    const status = getErrorStatus(err);
    const rawMsg = err instanceof Error ? err.message : String(err);
    const formatted = formatUpstreamError('gemini', status, rawMsg);
    throw new AiProviderError('gemini', formatted.status, formatted.message);
  }
}

async function callOpenAICompatible(
  provider: Exclude<AiProviderId, 'gemini'>,
  model: string,
  req: AiCallRequest,
  env: EnvLike,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const cfg = getProviderConfig(provider);
  const apiKey = env[cfg.envVarName]?.trim();
  if (!apiKey) {
    throw new AiProviderError(
      provider,
      503,
      `API key ${cfg.label} belum dikonfigurasi di Settings > Secrets.`,
    );
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  if (provider === 'openrouter') {
    if (env.APP_URL?.trim()) {
      headers['HTTP-Referer'] = env.APP_URL.trim();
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

  const sendOpenAiRequest = async (includeJsonFormat: boolean): Promise<Response> => {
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
    return fetchImpl(cfg.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
      signal: AbortSignal.timeout(req.timeoutMs ?? 55_000),
    });
  };

  let response: Response;
  try {
    response = await sendOpenAiRequest(true);
    if (response.status === 400) {
      const firstBody = await response.clone().text().catch(() => '');
      if (
        /response_format|json_object|json mode|structured|json_validate_failed|failed to validate json|failed_generation/i.test(
          firstBody,
        )
      ) {
        response = await sendOpenAiRequest(false);
      }
    }
  } catch (err) {
    const status = getErrorStatus(err);
    const rawMsg = err instanceof Error ? err.message : String(err);
    const formatted = formatUpstreamError(provider, status, rawMsg);
    throw new AiProviderError(provider, formatted.status, formatted.message);
  }

  if (!response.ok) {
    let rawBody = '';
    try {
      rawBody = await response.text();
    } catch {
      // ignore
    }
    let detail = rawBody;
    try {
      const parsed = JSON.parse(rawBody) as { error?: { message?: string } | string };
      if (typeof parsed?.error === 'string') detail = parsed.error;
      else if (typeof parsed?.error?.message === 'string') detail = parsed.error.message;
    } catch {
      // keep rawBody
    }
    const formatted = formatUpstreamError(provider, response.status, detail);
    throw new AiProviderError(provider, formatted.status, formatted.message);
  }

  const payload = (await response.json()) as {
    choices?: Array<{
      finish_reason?: string;
      message?: { content?: string | Array<{ type?: string; text?: string }>; reasoning?: string };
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
      throw new AiProviderError(
        provider,
        502,
        `Output ${cfg.label} terpotong karena batas token. Coba naskah lebih ringkas atau pilih Gemini di Pengaturan.`,
      );
    }
    throw new AiProviderError(
      provider,
      502,
      `${cfg.label} tidak mengembalikan teks JSON.`,
    );
  }
  return text;
}

export async function runWithFallback(
  attempts: FallbackAttempt[],
  caller: (attempt: FallbackAttempt) => Promise<string>,
): Promise<AiCallSuccess> {
  if (attempts.length === 0) {
    throw new AiProviderError(
      'gemini',
      503,
      'Belum ada API key AI yang dikonfigurasi di Settings > Secrets (GEMINI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY, atau OPENAI_API_KEY).',
    );
  }

  const trail: FallbackTrailItem[] = [];
  let lastError: AiProviderError | null = null;

  for (const attempt of attempts) {
    try {
      const text = await caller(attempt);
      return {
        text,
        providerUsed: attempt.provider,
        providerLabel: getProviderConfig(attempt.provider).label,
        modelUsed: attempt.model,
        fallbackTrail: trail,
      };
    } catch (err) {
      const status = getErrorStatus(err);
      const rawMessage = err instanceof Error ? err.message : String(err);
      const aiErr =
        err instanceof AiProviderError
          ? err
          : new AiProviderError(attempt.provider, status, rawMessage);
      lastError = aiErr;
      trail.push({
        provider: attempt.provider,
        model: attempt.model,
        status: aiErr.status,
        reason: aiErr.message,
      });
    }
  }

  throw (
    lastError ??
    new AiProviderError('gemini', 503, 'Semua penyedia AI gagal memproses permintaan.')
  );
}

export async function invokeAiWithFallback(
  options: {
    preferredProvider: AiProviderId;
    preferredModel?: unknown;
    request: AiCallRequest;
    requireVision?: boolean;
    env?: EnvLike;
    fetchImpl?: typeof fetch;
  },
): Promise<AiCallSuccess> {
  const env = options.env ?? process.env;
  const attempts = buildAttemptPlan(
    options.preferredProvider,
    options.preferredModel,
    env,
    Boolean(options.requireVision),
  );

  return runWithFallback(attempts, (attempt) => {
    if (attempt.provider === 'gemini') {
      return callGemini(attempt.model, options.request, env);
    }
    return callOpenAICompatible(
      attempt.provider,
      attempt.model,
      options.request,
      env,
      options.fetchImpl,
    );
  });
}

// Prompt builders live in src/utils/aiPrompts.ts so static GitHub Pages builds can reuse them verbatim.
export * from "../src/utils/aiPrompts.ts";
