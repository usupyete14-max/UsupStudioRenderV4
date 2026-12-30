import {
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
  dispatchStaticAiEndpoint,
  hasAnyUserApiKey,
  isStaticBackendDetected,
  isStaticHostResponse,
  markStaticBackendDetected,
} from './browserAiClient';

export const AI_VO_SCRIPT_ENDPOINT = '/api/ai/vo-script';

export type VoStylePreset = 'auto' | 'sinematik' | 'hangat' | 'horor' | 'energik';
export type VoDeliveryMode = 'narasi' | 'dialog';

export interface VoStyleOption {
  id: VoStylePreset;
  label: string;
}

export const VO_STYLE_OPTIONS: readonly VoStyleOption[] = [
  { id: 'auto', label: 'Otomatis sesuai naskah' },
  { id: 'sinematik', label: 'Sinematik' },
  { id: 'hangat', label: 'Hangat / Bercerita' },
  { id: 'horor', label: 'Horor / Tegang' },
  { id: 'energik', label: 'Energik / Cepat' },
];

export interface VoModeOption {
  id: VoDeliveryMode;
  label: string;
}

export const VO_MODE_OPTIONS: readonly VoModeOption[] = [
  { id: 'narasi', label: 'Narator tunggal' },
  { id: 'dialog', label: 'Multi-tokoh' },
];

export interface VoSegment {
  adegan: number;
  durasi: number | null;
  teksVo: string;
}

export interface VoScriptData {
  judul: string;
  gayaSuara: string;
  scriptVo: string;
  segmen: VoSegment[];
  audioTags: string[];
  wordCount: number;
  charCount: number;
  estimatedSeconds: number;
}

export type VoGenerationResult =
  | {
      ok: true;
      data: VoScriptData;
      fallbackNote: string | null;
    }
  | {
      ok: false;
      reason: 'api' | 'validation' | 'aborted';
      message: string;
    };

/**
 * Strips stray SSML/XML tags (not supported by ElevenLabs v4) and markdown fences/bolding
 * while preserving inline lowercase square-bracket audio tags like [whispers] or [short pause].
 */
export function stripSsmlAndMarkdown(raw: string): string {
  return raw
    .replace(/^```[\w-]*\s*/i, '')
    .replace(/```\s*$/i, '')
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractAudioTags(voText: string): string[] {
  const matches = voText.match(/\[[^\]\n]{1,48}\]/g) ?? [];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const tag of matches) {
    const clean = tag.trim().toLowerCase();
    if (!seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
    }
  }
  return unique;
}

export function countWordsWithoutTags(voText: string): number {
  const spoken = voText.replace(/\[[^\]\n]{1,48}\]/g, ' ').trim();
  if (!spoken) return 0;
  return spoken.split(/\s+/).filter(Boolean).length;
}

/**
 * Estimates spoken Indonesian VO duration in seconds (default 135 WPM)
 * plus allowance for ElevenLabs v4 pause tags.
 */
export function estimateVoDurationSeconds(voText: string, wordsPerMinute = 135): number {
  const words = countWordsWithoutTags(voText);
  const wpm = Math.max(60, wordsPerMinute);
  let seconds = (words / wpm) * 60;

  const tags = voText.match(/\[[^\]\n]{1,48}\]/g) ?? [];
  for (const rawTag of tags) {
    const t = rawTag.toLowerCase();
    if (t.includes('long pause')) seconds += 1.4;
    else if (t.includes('short pause')) seconds += 0.45;
    else if (t.includes('pause') || t.includes('beat')) seconds += 0.85;
  }
  return Math.max(0, Math.round(seconds * 10) / 10);
}

export function parseVoScriptResponse(
  rawText: string,
): { ok: true; data: VoScriptData } | { ok: false; message: string } {
  const cleaned = extractJsonText(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, message: 'Respons script VO dari AI bukan JSON yang valid.' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, message: 'Respons script VO harus berupa objek JSON.' };
  }
  const rec = parsed as Record<string, unknown>;
  const rawVo =
    typeof rec.script_vo === 'string'
      ? rec.script_vo
      : typeof rec.scriptVo === 'string'
        ? rec.scriptVo
        : '';
  const scriptVo = stripSsmlAndMarkdown(rawVo);
  if (!scriptVo) {
    return { ok: false, message: 'Kolom script_vo dari AI masih kosong.' };
  }

  const rawSegments = Array.isArray(rec.segmen) ? rec.segmen : [];
  const segmen: VoSegment[] = rawSegments
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, idx) => {
      const adeganNum = Number(item.adegan);
      const dur = Number(item.durasi);
      const rawLine =
        typeof item.teks_vo === 'string'
          ? item.teks_vo
          : typeof item.teksVo === 'string'
            ? item.teksVo
            : '';
      return {
        adegan: Number.isFinite(adeganNum) && adeganNum > 0 ? Math.round(adeganNum) : idx + 1,
        durasi: Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : null,
        teksVo: stripSsmlAndMarkdown(rawLine),
      };
    })
    .filter((s) => Boolean(s.teksVo));

  const judul =
    typeof rec.judul === 'string' && rec.judul.trim()
      ? rec.judul.trim()
      : 'Script VO ElevenLabs v4';
  const gayaSuara =
    typeof rec.gaya_suara === 'string' && rec.gaya_suara.trim()
      ? rec.gaya_suara.trim()
      : 'Sesuaikan suara natural ElevenLabs v4 dengan suasana cerita.';

  return {
    ok: true,
    data: {
      judul,
      gayaSuara,
      scriptVo,
      segmen,
      audioTags: extractAudioTags(scriptVo),
      wordCount: countWordsWithoutTags(scriptVo),
      charCount: scriptVo.length,
      estimatedSeconds: estimateVoDurationSeconds(scriptVo),
    },
  };
}

export interface GenerateVoScriptOptions {
  script: string;
  studyJson?: string;
  storyJson?: string;
  voiceStyle?: VoStylePreset;
  voMode?: VoDeliveryMode;
  provider?: AiProviderId;
  model?: string;
  userApiKeys?: UserApiKeyMap;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

interface ServerVoPayload {
  text?: string;
  providerUsed?: AiProviderId;
  providerLabel?: string;
  modelUsed?: string;
  fallbackTrail?: FallbackTrailItem[];
}

export async function generateVoScript(
  options: GenerateVoScriptOptions,
): Promise<VoGenerationResult> {
  const {
    script,
    studyJson,
    storyJson,
    voiceStyle = 'auto',
    voMode = 'narasi',
    provider = DEFAULT_AI_PROVIDER,
    model = DEFAULT_GEMINI_MODEL,
    userApiKeys,
    signal,
    fetchImpl = fetch,
  } = options;

  const trimmedScript = script.trim();
  if (!trimmedScript) {
    return {
      ok: false,
      reason: 'validation',
      message: 'Kotak Naskah utama masih kosong. Tulis atau tempel naskah terlebih dahulu.',
    };
  }

  const requestBody: Record<string, unknown> = {
    script: trimmedScript,
    studyJson: studyJson?.trim() || undefined,
    storyJson: storyJson?.trim() || undefined,
    voiceStyle,
    voMode,
    provider,
    model: model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL,
  };

  let payload: ServerVoPayload;
  if (isStaticBackendDetected() && hasAnyUserApiKey(userApiKeys)) {
    const directRes = await dispatchStaticAiEndpoint(
      AI_VO_SCRIPT_ENDPOINT,
      requestBody,
      userApiKeys,
      fetchImpl,
      signal,
    );
    if (!directRes.ok) {
      return {
        ok: false,
        reason: directRes.aborted ? 'aborted' : 'api',
        message: directRes.message,
      };
    }
    payload = directRes.payload;
  } else {
    let response: Response;
    try {
      response = await fetchImpl(AI_VO_SCRIPT_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildUserKeyHeaders(userApiKeys),
        },
        body: JSON.stringify(requestBody),
        signal,
      });
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return { ok: false, reason: 'aborted', message: 'Pembuatan script VO dibatalkan.' };
      }
      return {
        ok: false,
        reason: 'api',
        message:
          err instanceof Error
            ? `Gagal menghubungi server VO: ${err.message}`
            : 'Gagal menghubungi server untuk membuat script VO.',
      };
    }

    const contentType = response.headers?.get?.('content-type') ?? '';
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      if (isStaticHostResponse(response.status, contentType, errText)) {
        markStaticBackendDetected();
        const directRes = await dispatchStaticAiEndpoint(
          AI_VO_SCRIPT_ENDPOINT,
          requestBody,
          userApiKeys,
          fetchImpl,
          signal,
        );
        if (!directRes.ok) {
          return {
            ok: false,
            reason: directRes.aborted ? 'aborted' : 'api',
            message: directRes.message,
          };
        }
        payload = directRes.payload;
      } else {
        return {
          ok: false,
          reason: 'api',
          message: formatApiError(response.status, errText),
        };
      }
    } else {
      const rawText = await response.text().catch(() => '');
      if (isStaticHostResponse(response.status, contentType, rawText)) {
        markStaticBackendDetected();
        const directRes = await dispatchStaticAiEndpoint(
          AI_VO_SCRIPT_ENDPOINT,
          requestBody,
          userApiKeys,
          fetchImpl,
          signal,
        );
        if (!directRes.ok) {
          return {
            ok: false,
            reason: directRes.aborted ? 'aborted' : 'api',
            message: directRes.message,
          };
        }
        payload = directRes.payload;
      } else {
        try {
          payload = JSON.parse(rawText) as ServerVoPayload;
        } catch {
          return { ok: false, reason: 'api', message: 'Respons server script VO tidak valid.' };
        }
      }
    }
  }

  const parsed = parseVoScriptResponse(payload.text ?? '');
  if (!parsed.ok) {
    return { ok: false, reason: 'validation', message: parsed.message };
  }

  return {
    ok: true,
    data: parsed.data,
    fallbackNote: summarizeFallbackTrail(
      payload.fallbackTrail,
      payload.providerLabel ?? payload.providerUsed,
      payload.modelUsed,
    ),
  };
}
