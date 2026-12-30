import type { Shot, Story } from '../types/story';

export const AUTO_LINE_MAX_CHARS = 24;
export const AUTO_PAUSE_BREAK_SECONDS = 0.6;

export interface WhisperWordChunk {
  text: string;
  timestamp: [number | null, number | null];
}

export interface SyncedLyricRow {
  id: string;
  text: string;
  time: number;
  matched: boolean;
}

function makeRowId(index: number): string {
  return `sync-${index}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Normalizes a word for fuzzy Indonesian lyric matching:
 * strips highlight asterisks and punctuation, lowercases, folds whitespace.
 */
export function normalizeLyricToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\*/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Computes normalized Levenshtein similarity in [0, 1].
 */
export function tokenSimilarity(a: string, b: string): number {
  const s1 = normalizeLyricToken(a);
  const s2 = normalizeLyricToken(b);
  if (!s1 && !s2) return 1;
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  // Quick prefix/substring bonus for clipped Whisper syllables
  const maxLen = Math.max(s1.length, s2.length);
  const m = s1.length;
  const n = s2.length;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const c1 = s1.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = c1 === s2.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return Math.max(0, 1 - prev[n] / maxLen);
}

interface CleanWhisperWord {
  raw: string;
  norm: string;
  start: number;
  end: number;
}

export function cleanWhisperChunks(
  chunks: WhisperWordChunk[],
  audioDuration: number,
): CleanWhisperWord[] {
  const out: CleanWhisperWord[] = [];
  const safeDur = Math.max(0.1, Number.isFinite(audioDuration) ? audioDuration : 0);
  let lastEnd = 0;

  for (const ch of chunks) {
    const raw = String(ch?.text ?? '').trim();
    if (!raw) continue;
    const norm = normalizeLyricToken(raw);
    if (!norm) continue;

    const rawStart = Array.isArray(ch.timestamp) ? ch.timestamp[0] : null;
    const rawEnd = Array.isArray(ch.timestamp) ? ch.timestamp[1] : null;

    let start =
      typeof rawStart === 'number' && Number.isFinite(rawStart) ? Math.max(0, rawStart) : lastEnd;
    if (safeDur > 0) start = Math.min(start, safeDur);

    let end =
      typeof rawEnd === 'number' && Number.isFinite(rawEnd)
        ? Math.max(start, rawEnd)
        : start + 0.35;
    if (safeDur > 0) end = Math.min(end, safeDur);

    out.push({ raw, norm, start, end });
    lastEnd = Math.max(lastEnd, end);
  }

  // Ensure strictly non-decreasing start times
  for (let i = 1; i < out.length; i++) {
    if (out[i].start < out[i - 1].start) {
      out[i].start = out[i - 1].start;
    }
    if (out[i].end < out[i].start) {
      out[i].end = out[i].start;
    }
  }
  return out;
}

/**
 * Ensures rows have finite, non-negative, 2-decimal rounded, non-decreasing times.
 */
export function enforceSortedTimestamps(rows: SyncedLyricRow[]): SyncedLyricRow[] {
  const sorted = [...rows]
    .map((r) => ({
      ...r,
      time: Number.isFinite(r.time) && r.time >= 0 ? Number(r.time.toFixed(2)) : 0,
    }))
    .sort((a, b) => a.time - b.time);

  let prev = 0;
  return sorted.map((r, i) => {
    const t = i === 0 ? Math.max(0, r.time) : Math.max(prev, r.time);
    prev = Number(t.toFixed(2));
    return { ...r, time: prev };
  });
}

function interpolateUnmatchedTimes(
  rows: SyncedLyricRow[],
  audioDuration: number,
): SyncedLyricRow[] {
  const safeDur = Math.max(0.5, Number.isFinite(audioDuration) ? audioDuration : rows.length * 2.5);
  const result = rows.map((r) => ({ ...r }));

  // Gather indices with confident matches
  const matchedIndices: number[] = [];
  for (let i = 0; i < result.length; i++) {
    if (result[i].matched) matchedIndices.push(i);
  }

  if (matchedIndices.length === 0) {
    const step = safeDur / Math.max(1, result.length + 0.5);
    return result.map((r, i) => ({
      ...r,
      time: Number((i * step).toFixed(2)),
    }));
  }

  // Leading unmatched rows before first match
  const firstIdx = matchedIndices[0];
  if (firstIdx > 0) {
    const firstTime = result[firstIdx].time;
    const step = firstTime / (firstIdx + 0.5);
    for (let i = 0; i < firstIdx; i++) {
      result[i].time = Number(Math.max(0, i * step).toFixed(2));
    }
  }

  // Internal gaps between matched rows
  for (let k = 0; k < matchedIndices.length - 1; k++) {
    const a = matchedIndices[k];
    const b = matchedIndices[k + 1];
    if (b - a <= 1) continue;
    const tA = result[a].time;
    const tB = Math.max(tA, result[b].time);
    const span = b - a;
    for (let i = a + 1; i < b; i++) {
      const ratio = (i - a) / span;
      result[i].time = Number((tA + (tB - tA) * ratio).toFixed(2));
    }
  }

  // Trailing unmatched rows after last match
  const lastIdx = matchedIndices[matchedIndices.length - 1];
  if (lastIdx < result.length - 1) {
    const lastTime = result[lastIdx].time;
    const remainCount = result.length - 1 - lastIdx;
    const avail = Math.max(remainCount * 1.2, safeDur - lastTime - 0.5);
    const step = Math.min(3.5, avail / (remainCount + 1));
    for (let i = lastIdx + 1; i < result.length; i++) {
      const raw = lastTime + step * (i - lastIdx);
      result[i].time = Number(Math.min(Math.max(0, safeDur - 0.25), raw).toFixed(2));
    }
  }

  return enforceSortedTimestamps(result);
}

/**
 * Aligns optional user-provided lyrics (one line per row) to Whisper word timestamps
 * using tolerant monotonic sequence alignment (DP with fuzzy similarity).
 * If lyricsText is empty, groups Whisper words into readable lines automatically.
 */
export function alignLyricsToWhisperWords(
  lyricsText: string,
  chunks: WhisperWordChunk[],
  audioDuration: number,
): SyncedLyricRow[] {
  const words = cleanWhisperChunks(chunks, audioDuration);
  const userLines = lyricsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  // Mode B: no lyrics provided -> build lines directly from Whisper chunks
  if (userLines.length === 0) {
    if (words.length === 0) return [];
    const lines: SyncedLyricRow[] = [];
    let buf: CleanWhisperWord[] = [];
    let bufLen = 0;

    const flush = () => {
      if (buf.length === 0) return;
      const joined = buf
        .map((w) => w.raw)
        .join(' ')
        .replace(/\s+([,.!?;:])/g, '$1')
        .trim();
      if (joined) {
        lines.push({
          id: makeRowId(lines.length),
          text: joined,
          time: Number(buf[0].start.toFixed(2)),
          matched: true,
        });
      }
      buf = [];
      bufLen = 0;
    };

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const prev = buf[buf.length - 1];
      if (prev) {
        const gap = w.start - prev.end;
        const candidateLen =
          buf.map((item) => item.raw).join(' ').length + 1 + w.raw.length;
        const endsSentence = /[.!?]$/.test(prev.raw);
        const endsClause = /[,;:]$/.test(prev.raw) && buf.length >= 2;
        if (
          gap > AUTO_PAUSE_BREAK_SECONDS ||
          candidateLen > AUTO_LINE_MAX_CHARS ||
          endsSentence ||
          endsClause
        ) {
          flush();
        }
      }
      buf.push(w);
      bufLen += w.raw.length + 1;
    }
    flush();
    return enforceSortedTimestamps(lines);
  }

  // Mode A: user provided lyrics -> fuzzy monotonic alignment
  if (words.length === 0) {
    return interpolateUnmatchedTimes(
      userLines.map((text, idx) => ({
        id: makeRowId(idx),
        text,
        time: 0,
        matched: false,
      })),
      audioDuration,
    );
  }

  // Flatten lyric lines into tokens remembering their line index
  const lyricTokens: Array<{ lineIdx: number; norm: string }> = [];
  for (let li = 0; li < userLines.length; li++) {
    const rawParts = userLines[li].split(/\s+/);
    for (const part of rawParts) {
      const norm = normalizeLyricToken(part);
      if (norm) lyricTokens.push({ lineIdx: li, norm });
    }
  }

  const L = lyricTokens.length;
  const W = words.length;
  const SIM_THRESHOLD = 0.54;
  const GAP_LYRIC = -0.32;
  const GAP_WHISPER = -0.18;

  // Monotonic Needleman-Wunsch-style DP table (float32 for speed & low memory)
  const stride = W + 1;
  const dp = new Float32Array((L + 1) * stride);
  const trace = new Uint8Array((L + 1) * stride); // 1=diag, 2=up (skip lyric), 3=left (skip whisper)

  for (let i = 1; i <= L; i++) {
    dp[i * stride] = dp[(i - 1) * stride] + GAP_LYRIC;
    trace[i * stride] = 2;
  }
  for (let j = 1; j <= W; j++) {
    dp[j] = dp[j - 1] + GAP_WHISPER;
    trace[j] = 3;
  }

  for (let i = 1; i <= L; i++) {
    const lt = lyricTokens[i - 1].norm;
    const rowOff = i * stride;
    const prevOff = (i - 1) * stride;
    for (let j = 1; j <= W; j++) {
      const sim = tokenSimilarity(lt, words[j - 1].norm);
      const matchScore = sim >= SIM_THRESHOLD ? sim * 1.45 - 0.15 : -0.85;

      const diag = dp[prevOff + (j - 1)] + matchScore;
      const up = dp[prevOff + j] + GAP_LYRIC;
      const left = dp[rowOff + (j - 1)] + GAP_WHISPER;

      if (diag >= up && diag >= left) {
        dp[rowOff + j] = diag;
        trace[rowOff + j] = 1;
      } else if (up >= left) {
        dp[rowOff + j] = up;
        trace[rowOff + j] = 2;
      } else {
        dp[rowOff + j] = left;
        trace[rowOff + j] = 3;
      }
    }
  }

  // Traceback to map each matched lyric token to a Whisper word start time
  const lineFirstTime = new Array<number | null>(userLines.length).fill(null);
  let i = L;
  let j = W;
  while (i > 0 && j > 0) {
    const move = trace[i * stride + j];
    if (move === 1) {
      const lt = lyricTokens[i - 1];
      const ww = words[j - 1];
      if (tokenSimilarity(lt.norm, ww.norm) >= SIM_THRESHOLD) {
        const existing = lineFirstTime[lt.lineIdx];
        if (existing === null || ww.start < existing) {
          lineFirstTime[lt.lineIdx] = ww.start;
        }
      }
      i--;
      j--;
    } else if (move === 2) {
      i--;
    } else {
      j--;
    }
  }

  const rawRows: SyncedLyricRow[] = userLines.map((text, idx) => {
    const t = lineFirstTime[idx];
    return {
      id: makeRowId(idx),
      text,
      time: t !== null ? Number(t.toFixed(2)) : 0,
      matched: t !== null,
    };
  });

  // Ensure matched rows are monotonic before interpolating gaps
  let maxMatched = 0;
  for (const r of rawRows) {
    if (r.matched) {
      if (r.time < maxMatched) r.time = maxMatched;
      else maxMatched = r.time;
    }
  }

  return interpolateUnmatchedTimes(rawRows, audioDuration);
}

/**
 * Builds a ketik_kode shot JSON object populated with baris, sorted waktu, and durasi.
 */
export function buildKetikKodeShotFromSyncedLyrics(
  rows: SyncedLyricRow[],
  audioDuration: number,
  existingShot?: Partial<Shot>,
): Shot {
  const cleanRows = enforceSortedTimestamps(
    rows.filter((r) => typeof r.text === 'string'),
  );
  const baris = cleanRows.map((r) => r.text);
  const waktu = cleanRows.map((r) => r.time);
  const lastTime = waktu.length > 0 ? waktu[waktu.length - 1] : 0;
  const durasi = Number(
    Math.max(
      Number.isFinite(audioDuration) && audioDuration > 0 ? audioDuration : 0,
      lastTime + 1.5,
      1,
    ).toFixed(2),
  );

  const next: Shot = {
    ...(existingShot?.tipe === 'ketik_kode' ? existingShot : {}),
    tipe: 'ketik_kode',
    durasi,
    baris,
    waktu,
  };
  return next;
}

/**
 * Normalizes a list of beat timestamps into finite, non-negative, 2-decimal sorted values.
 */
export function normalizeBeatList(beats: number[], maxDuration?: number): number[] {
  const limit =
    typeof maxDuration === 'number' && Number.isFinite(maxDuration) && maxDuration > 0
      ? maxDuration
      : Infinity;
  return beats
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= limit)
    .map((v) => Number(v.toFixed(2)))
    .sort((a, b) => a - b);
}

/**
 * Builds the exact auto-synced JSON Story structure:
 * { ukuran: [720, 1280], fps: 24, judul, shots: [{ durasi, baris, waktu, beat }] }
 */
export function buildAutoSyncStory(params: {
  title: string;
  duration: number;
  rows: SyncedLyricRow[];
  beats: number[];
  fps?: number;
  ukuran?: [number, number];
}): Story {
  const durasi = Number(
    Math.max(0.5, Number.isFinite(params.duration) ? params.duration : 0).toFixed(2),
  );
  const cleanRows = enforceSortedTimestamps(
    params.rows.filter((r) => typeof r.text === 'string' && r.text.trim().length > 0),
  );
  const baris = cleanRows.map((r) => r.text);
  const waktu = cleanRows.map((r) => r.time);
  const beat = normalizeBeatList(params.beats, durasi);

  return {
    ukuran: params.ukuran ?? [720, 1280],
    fps: params.fps ?? 24,
    judul: params.title.trim() || 'Lagu Sinkron',
    shots: [
      {
        durasi,
        baris,
        waktu,
        beat,
      },
    ],
  };
}

export interface AutoSyncData {
  title: string;
  duration: number;
  rows: SyncedLyricRow[];
  beats: number[];
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstPresentKey(obj: Record<string, unknown>, candidates: readonly string[]): string | null {
  for (const key of candidates) {
    if (key in obj) return key;
  }
  return null;
}

const LINE_KEY_CANDIDATES = ['baris', 'lirik', 'lines', 'lyrics'] as const;
const TIME_KEY_CANDIDATES = ['waktu', 'times', 'timestamps', 'detik'] as const;
const BEAT_KEY_CANDIDATES = ['beat', 'beats', 'ketukan'] as const;

/**
 * Merges synced Whisper lyrics, timestamps, and detected beats into the active
 * Skill / Engine Package / built-in JSON template WITHOUT stripping the skill's
 * own visual, style, layout, or shot fields.
 */
export function mergeAutoSyncIntoTemplate(
  templateJson: unknown,
  params: AutoSyncData,
  options?: { kartun2d?: boolean },
): Record<string, unknown> {
  const durasi = Number(
    Math.max(0.5, Number.isFinite(params.duration) ? params.duration : 0).toFixed(2),
  );
  const cleanRows = enforceSortedTimestamps(
    params.rows.filter((r) => typeof r.text === 'string' && r.text.trim().length > 0),
  );
  const baris = cleanRows.map((r) => r.text);
  const waktu = cleanRows.map((r) => r.time);
  const beat = normalizeBeatList(params.beats, durasi);

  if (!isPlainRecord(templateJson)) {
    return buildAutoSyncStory({
      title: params.title,
      duration: durasi,
      rows: cleanRows,
      beats: beat,
    }) as unknown as Record<string, unknown>;
  }

  const cloned = JSON.parse(JSON.stringify(templateJson)) as Record<string, unknown>;
  if (typeof cloned.judul !== 'string' || !cloned.judul.trim()) {
    cloned.judul = params.title.trim() || 'Lagu Sinkron';
  }

  if (options?.kartun2d && Array.isArray(cloned.shots) && cloned.shots.length > 0) {
    const first = isPlainRecord(cloned.shots[0]) ? cloned.shots[0] : {};
    cloned.shots = [
      {
        ...first,
        durasi,
        teks: baris.length > 0 ? baris : ['...'],
      },
    ];
    return cloned;
  }

  if (Array.isArray(cloned.shots) && cloned.shots.length > 0) {
    const shots = cloned.shots.filter(isPlainRecord);
    if (shots.length > 0) {
      let targetIdx = shots.findIndex((s) => firstPresentKey(s, LINE_KEY_CANDIDATES) !== null);
      if (targetIdx < 0) {
        targetIdx = shots.findIndex((s) => firstPresentKey(s, TIME_KEY_CANDIDATES) !== null);
      }
      if (targetIdx < 0) {
        targetIdx = shots.findIndex((s) => firstPresentKey(s, BEAT_KEY_CANDIDATES) !== null);
      }
      if (targetIdx < 0) targetIdx = 0;

      const target = { ...shots[targetIdx] };
      const lineKey =
        firstPresentKey(target, LINE_KEY_CANDIDATES) ??
        ('teks' in target ? 'teks' : 'baris');
      const timeKey = firstPresentKey(target, TIME_KEY_CANDIDATES) ?? 'waktu';
      const beatKey = firstPresentKey(target, BEAT_KEY_CANDIDATES) ?? 'beat';
      const durKey = 'duration' in target && !('durasi' in target) ? 'duration' : 'durasi';

      target[durKey] = durasi;
      target[lineKey] = typeof target[lineKey] === 'string' ? baris.join('\n') : baris;
      target[timeKey] = waktu;
      target[beatKey] = beat;

      cloned.shots = [target];
      return cloned;
    }
  }

  // Root-level JSON schema (common for Engine Package v1 modules without shots[])
  const lineKey =
    firstPresentKey(cloned, LINE_KEY_CANDIDATES) ??
    ('teks' in cloned ? 'teks' : 'baris');
  const timeKey = firstPresentKey(cloned, TIME_KEY_CANDIDATES) ?? 'waktu';
  const beatKey = firstPresentKey(cloned, BEAT_KEY_CANDIDATES) ?? 'beat';
  const durKey = 'duration' in cloned && !('durasi' in cloned) ? 'duration' : 'durasi';

  cloned[durKey] = durasi;
  cloned[lineKey] = typeof cloned[lineKey] === 'string' ? baris.join('\n') : baris;
  cloned[timeKey] = waktu;
  cloned[beatKey] = beat;
  return cloned;
}


