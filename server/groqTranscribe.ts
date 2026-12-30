export interface NormalizedWordChunk {
  text: string;
  timestamp: [number | null, number | null];
}

export interface ParsedGroqTranscription {
  text: string;
  chunks: NormalizedWordChunk[];
}

export const GROQ_TRANSCRIBE_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
export const GROQ_WHISPER_MODEL = 'whisper-large-v3';
export const GROQ_TRANSCRIBE_LANGUAGE = 'id';
export const MAX_TRANSCRIBE_BYTES = 24 * 1024 * 1024; // stay safely under Groq's 25 MB limit

export function sanitizeAudioFilename(raw: unknown, fallbackMime = 'audio/mpeg'): string {
  const base =
    typeof raw === 'string' && raw.trim()
      ? raw.trim().split(/[/\\]/).pop() ?? ''
      : '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const lower = cleaned.toLowerCase();
  if (lower.endsWith('.mp3') || lower.endsWith('.wav')) {
    return cleaned;
  }
  return fallbackMime.includes('wav') ? 'audio.wav' : 'audio.mp3';
}

export function resolveSafeAudioMime(rawMime: unknown, fileName: string): string | null {
  const mime = typeof rawMime === 'string' ? rawMime.split(';')[0].trim().toLowerCase() : '';
  const lowerName = fileName.toLowerCase();

  if (
    mime === 'audio/mpeg' ||
    mime === 'audio/mp3' ||
    (mime === 'application/octet-stream' && lowerName.endsWith('.mp3'))
  ) {
    return 'audio/mpeg';
  }
  if (
    mime === 'audio/wav' ||
    mime === 'audio/x-wav' ||
    mime === 'audio/wave' ||
    (mime === 'application/octet-stream' && lowerName.endsWith('.wav'))
  ) {
    return 'audio/wav';
  }
  if (!mime && lowerName.endsWith('.mp3')) return 'audio/mpeg';
  if (!mime && lowerName.endsWith('.wav')) return 'audio/wav';
  return null;
}

/**
 * Checks basic container magic bytes for MP3 (ID3 tag or MPEG frame sync) and WAV (RIFF...WAVE).
 */
export function hasValidAudioMagicBytes(buffer: Uint8Array, mime: string): boolean {
  if (buffer.byteLength < 12) return false;
  if (mime.includes('wav')) {
    const riff =
      buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46;
    const wave =
      buffer[8] === 0x57 && buffer[9] === 0x41 && buffer[10] === 0x56 && buffer[11] === 0x45;
    return riff && wave;
  }
  // MP3: ID3v2 header or MPEG audio frame sync (11 set bits: 0xFF 0xE0+)
  const isId3 = buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33;
  const isFrameSync = buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
  return isId3 || isFrameSync;
}

/**
 * Converts Groq verbose_json transcription response into normalized word timestamp chunks.
 */
export function parseGroqVerboseTranscription(payload: unknown): ParsedGroqTranscription {
  if (typeof payload !== 'object' || payload === null) {
    return { text: '', chunks: [] };
  }
  const rec = payload as {
    text?: unknown;
    words?: unknown;
    segments?: unknown;
  };
  const text = typeof rec.text === 'string' ? rec.text.trim() : '';
  const chunks: NormalizedWordChunk[] = [];

  if (Array.isArray(rec.words)) {
    for (const item of rec.words) {
      if (typeof item !== 'object' || item === null) continue;
      const w = item as { word?: unknown; text?: unknown; start?: unknown; end?: unknown };
      const wordText =
        typeof w.word === 'string'
          ? w.word.trim()
          : typeof w.text === 'string'
            ? w.text.trim()
            : '';
      if (!wordText) continue;
      const start =
        typeof w.start === 'number' && Number.isFinite(w.start) && w.start >= 0 ? w.start : null;
      const end =
        typeof w.end === 'number' && Number.isFinite(w.end) && w.end >= 0 ? w.end : null;
      chunks.push({ text: wordText, timestamp: [start, end] });
    }
  }

  // Fallback to segment timestamps if upstream returned no word-level array
  if (chunks.length === 0 && Array.isArray(rec.segments)) {
    for (const item of rec.segments) {
      if (typeof item !== 'object' || item === null) continue;
      const seg = item as { text?: unknown; start?: unknown; end?: unknown };
      const segText = typeof seg.text === 'string' ? seg.text.trim() : '';
      if (!segText) continue;
      const start =
        typeof seg.start === 'number' && Number.isFinite(seg.start) && seg.start >= 0
          ? seg.start
          : null;
      const end =
        typeof seg.end === 'number' && Number.isFinite(seg.end) && seg.end >= 0 ? seg.end : null;
      const words = segText.split(/\s+/).filter(Boolean);
      if (words.length === 1 || start === null || end === null || end <= start) {
        chunks.push({ text: segText, timestamp: [start, end] });
      } else {
        const step = (end - start) / words.length;
        for (let i = 0; i < words.length; i++) {
          chunks.push({
            text: words[i],
            timestamp: [Number((start + i * step).toFixed(2)), Number((start + (i + 1) * step).toFixed(2))],
          });
        }
      }
    }
  }

  return { text, chunks };
}

export async function transcribeAudioWithGroq(params: {
  audioBuffer: Uint8Array;
  fileName: string;
  mimeType: string;
  apiKey: string;
}): Promise<ParsedGroqTranscription> {
  const form = new FormData();
  const safeBytes = new Uint8Array(params.audioBuffer.byteLength);
  safeBytes.set(params.audioBuffer);
  const blob = new Blob([safeBytes], { type: params.mimeType });
  form.append('file', blob, params.fileName);
  form.append('model', GROQ_WHISPER_MODEL);
  form.append('language', GROQ_TRANSCRIBE_LANGUAGE);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');

  const upstream = await fetch(GROQ_TRANSCRIBE_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(90_000),
  });

  if (!upstream.ok) {
    const rawText = await upstream.text().catch(() => '');
    let detail = '';
    try {
      const parsed = JSON.parse(rawText) as { error?: { message?: string } | string };
      if (typeof parsed?.error === 'string') detail = parsed.error;
      else if (typeof parsed?.error?.message === 'string') detail = parsed.error.message;
    } catch {
      detail = rawText.slice(0, 180);
    }
    const err = new Error(
      upstream.status === 401
        ? 'GROQ_API_KEY ditolak oleh Groq.'
        : upstream.status === 429
          ? 'Batas permintaan Groq API tercapai.'
          : detail
            ? `Groq API error (${upstream.status}): ${detail.slice(0, 160)}`
            : `Groq API gagal (HTTP ${upstream.status}).`,
    ) as Error & { status?: number };
    err.status = upstream.status;
    throw err;
  }

  const json = (await upstream.json()) as unknown;
  return parseGroqVerboseTranscription(json);
}
