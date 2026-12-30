import { CONTOH_KARTUN_2D, KARTUN_2D_GUIDE_MD } from '../data/sampleKartun2dStory';
import type { Kartun2DStory } from '../types/kartun2d';
import type { CapturedShotFrame } from './frameCapture';
import {
  AI_GENERATE_ENDPOINT,
  buildUserKeyHeaders,
  DEFAULT_AI_PROVIDER,
  DEFAULT_GEMINI_MODEL,
  MAX_REPAIR_ATTEMPTS,
  MAX_REVIEW_ROUNDS,
  type AiProviderId,
  type GenerateStoryProgress,
  type UserApiKeyMap,
  type VisualReviewChange,
} from './geminiStory';
import { parseAndValidateKartun2DStory } from './kartun2dValidator';
import type { StoryValidationError } from './storyValidator';

export type Kartun2DPipelineResult =
  | {
      ok: true;
      story: Kartun2DStory;
      jsonText: string;
      repairCount: number;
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
      lastJsonText?: string;
      repairCount: number;
    }
  | {
      ok: false;
      reason: 'api' | 'aborted';
      message: string;
      lastJsonText?: string;
    };

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) return trimmed.slice(first, last + 1);
  return trimmed;
}

async function postJson(
  url: string,
  body: Record<string, unknown>,
  userApiKeys: UserApiKeyMap | undefined,
  signal: AbortSignal | undefined,
  fetchImpl: typeof fetch,
): Promise<
  | { ok: true; payload: { text?: string; providerUsed?: AiProviderId; providerLabel?: string; modelUsed?: string; fallbackTrail?: Array<{ reason?: string }> } }
  | { ok: false; aborted?: boolean; message: string }
> {
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildUserKeyHeaders(userApiKeys),
      },
      body: JSON.stringify(body),
      signal,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errObj = data.error as { message?: string } | undefined;
      return {
        ok: false,
        message: errObj?.message || `Permintaan AI gagal (${res.status}).`,
      };
    }
    return {
      ok: true,
      payload: data as {
        text?: string;
        providerUsed?: AiProviderId;
        providerLabel?: string;
        modelUsed?: string;
        fallbackTrail?: Array<{ reason?: string }>;
      },
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, aborted: true, message: 'Proses dibatalkan.' };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.',
    };
  }
}

export async function runKartun2DPipeline(options: {
  script: string;
  provider?: AiProviderId;
  model?: string;
  userApiKeys?: UserApiKeyMap;
  maxRepairs?: number;
  maxReviewRounds?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onProgress?: (progress: GenerateStoryProgress) => void;
  captureFrames?: (story: Kartun2DStory) => CapturedShotFrame[];
}): Promise<Kartun2DPipelineResult> {
  const {
    script,
    provider = DEFAULT_AI_PROVIDER,
    model = DEFAULT_GEMINI_MODEL,
    userApiKeys,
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
      message: 'Kotak Naskah masih kosong. Tulis alur cerita terlebih dahulu.',
    };
  }

  const sampleJson = JSON.stringify(CONTOH_KARTUN_2D, null, 2);
  const cleanModel = model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL;

  let currentStory: Kartun2DStory | null = null;
  let currentJsonText = '';
  let lastError: StoryValidationError | undefined;
  let repairCount = 0;
  let providerUsed: AiProviderId | undefined;
  let providerLabel: string | undefined;
  let modelUsed: string | undefined;
  let fallbackNote: string | null = null;

  for (let attempt = 0; attempt <= maxRepairs; attempt++) {
    if (signal?.aborted) {
      return { ok: false, reason: 'aborted', message: 'Proses dibatalkan.', lastJsonText: currentJsonText || undefined };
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
        name: 'Mesin Kartun 2D (Ilustrasi Cerita)',
        skillMd: KARTUN_2D_GUIDE_MD,
        sampleJson,
      },
    };
    if (attempt > 0 && lastError) {
      body.previousJson = currentJsonText;
      body.validationError = {
        location: lastError.location,
        message: lastError.message,
      };
      body.repairAttempt = attempt;
      body.maxRepairs = maxRepairs;
    }

    const res = await postJson(AI_GENERATE_ENDPOINT, body, userApiKeys, signal, fetchImpl);
    if (!res.ok) {
      return {
        ok: false,
        reason: res.aborted ? 'aborted' : 'api',
        message: res.message,
        lastJsonText: currentJsonText || undefined,
      };
    }

    providerUsed = res.payload.providerUsed ?? providerUsed;
    providerLabel = res.payload.providerLabel ?? providerLabel;
    modelUsed = res.payload.modelUsed ?? modelUsed;
    if (res.payload.fallbackTrail?.length && !fallbackNote) {
      fallbackNote = `Otomatis beralih ke ${providerLabel || providerUsed || 'provider cadangan'}.`;
    }

    const extracted = extractJsonText(res.payload.text ?? '');
    currentJsonText = extracted;

    const validation = parseAndValidateKartun2DStory(extracted);
    if (validation.ok) {
      currentStory = validation.story;
      currentJsonText = JSON.stringify(validation.story, null, 2);
      repairCount = attempt;
      break;
    }

    lastError = {
      location: validation.error.location,
      message: validation.error.message,
      snippet: validation.error.snippet,
    };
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

  if (!currentStory) {
    return { ok: false, reason: 'api', message: 'Gagal membuat JSON Kartun 2D.' };
  }

  if (!captureFrames || maxReviewRounds <= 0) {
    return {
      ok: true,
      story: currentStory,
      jsonText: currentJsonText,
      repairCount,
      providerUsed,
      providerLabel,
      modelUsed,
      fallbackNote,
      visualReviewRounds: 0,
      visualReviewChanges: [],
      preVisualReviewJson: null,
    };
  }

  // Real visual QA review loop via /api/ai/auto/review (only story patches accepted)
  const initialJson = currentJsonText;
  let preVisualReviewJson: string | null = null;
  let visualReviewRounds = 0;
  let visualReviewSummary: string | null = null;
  let visualReviewSkippedReason: string | null = null;
  const visualReviewChanges: VisualReviewChange[] = [];

  for (let round = 1; round <= maxReviewRounds; round++) {
    if (signal?.aborted) break;

    onProgress?.({
      attempt: repairCount,
      maxRepairs,
      phase: 'capturing',
      reviewRound: round,
      maxReviewRounds,
    });

    let images: CapturedShotFrame[] = [];
    try {
      images = captureFrames(currentStory);
    } catch (err) {
      visualReviewSkippedReason =
        err instanceof Error
          ? `Pemeriksaan visual dilewati: ${err.message}`
          : 'Pemeriksaan visual dilewati.';
      break;
    }
    if (images.length === 0) break;

    onProgress?.({
      attempt: repairCount,
      maxRepairs,
      phase: 'reviewing',
      reviewRound: round,
      maxReviewRounds,
    });

    const revRes = await postJson(
      '/api/ai/auto/review',
      {
        script: trimmedScript,
        studyJson: '',
        skillMd: KARTUN_2D_GUIDE_MD,
        currentJson: currentJsonText,
        currentEngineJs: '// Built-in Kartun 2D engine — only adjust "story", omit engineJs.',
        images,
        provider,
        model: cleanModel,
        round,
        maxRounds: maxReviewRounds,
      },
      userApiKeys,
      signal,
      fetchImpl,
    );
    if (!revRes.ok) {
      visualReviewSkippedReason = `Pemeriksaan visual dilewati: ${revRes.message}`;
      break;
    }

    visualReviewRounds = round;
    const revText = extractJsonText(revRes.payload.text ?? '');
    let parsedRev: Record<string, unknown> | null = null;
    try {
      parsedRev = JSON.parse(revText) as Record<string, unknown>;
    } catch {
      break;
    }

    if (typeof parsedRev.ringkasan === 'string' && parsedRev.ringkasan.trim()) {
      visualReviewSummary = parsedRev.ringkasan.trim();
    }
    if (!parsedRev.perlu_perbaikan) {
      break;
    }
    if (parsedRev.story && typeof parsedRev.story === 'object') {
      const recheck = parseAndValidateKartun2DStory(JSON.stringify(parsedRev.story));
      if (recheck.ok) {
        if (!preVisualReviewJson) preVisualReviewJson = initialJson;
        currentStory = recheck.story;
        currentJsonText = JSON.stringify(recheck.story, null, 2);
        if (Array.isArray(parsedRev.perubahan)) {
          for (const ch of parsedRev.perubahan) {
            if (ch && typeof ch === 'object') {
              const obj = ch as Record<string, unknown>;
              visualReviewChanges.push({
                round,
                shot: typeof obj.shot === 'number' ? obj.shot : 1,
                masalah: String(obj.masalah || 'komposisi'),
                tindakan: String(obj.tindakan || 'Diperbaiki otomatis'),
              });
            }
          }
        }
      }
    }
  }

  return {
    ok: true,
    story: currentStory,
    jsonText: currentJsonText,
    repairCount,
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
