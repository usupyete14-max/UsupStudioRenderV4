import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Cloud,
  Loader2,
  Music,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { formatDurationSeconds } from '../utils/audioHelpers';
import { formatBytes } from '../utils/renderMath';
import {
  decodeSongToMono16k,
  isSupportedSongFile,
  type DecodedSongForWhisper,
} from '../utils/songAudioDecoder';
import { detectBeatsWebAudio } from '../utils/beatDetector';
import {
  alignLyricsToWhisperWords,
  enforceSortedTimestamps,
  normalizeBeatList,
  type AutoSyncData,
  type SyncedLyricRow,
  type WhisperWordChunk,
} from '../utils/songSync';
import type { NarratorAudioAsset } from '../utils/audioProcessor';

interface SongSyncPanelProps {
  disabled: boolean;
  activeTargetLabel: string;
  onAutoSyncComplete: (payload: {
    asset: NarratorAudioAsset;
    data: AutoSyncData;
    fileName: string;
    autoPlay: boolean;
  }) => void;
  onAutoSyncUpdate: (data: AutoSyncData) => void;
  onReplayWithSong: () => void;
}

type StageState = 'idle' | 'running' | 'done' | 'error';

type WorkerMessage =
  | {
      type: 'progress';
      stage?: 'loading_model' | 'transcribing';
      status?: string;
      file?: string;
      message?: string;
      progress?: number;
      loaded?: number;
      total?: number;
    }
  | {
      type: 'done';
      text: string;
      chunks: WhisperWordChunk[];
    }
  | {
      type: 'error';
      message: string;
    };

function cleanSongTitle(fileName: string): string {
  return (
    fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() ||
    'Lagu Sinkron'
  );
}

function parseBeatText(raw: string): number[] {
  return raw
    .split(/[\s,;]+/)
    .map((part) => Number(part.trim()))
    .filter((n) => Number.isFinite(n) && n >= 0);
}

export function SongSyncPanel({
  disabled,
  activeTargetLabel,
  onAutoSyncComplete,
  onAutoSyncUpdate,
  onReplayWithSong,
}: SongSyncPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sourceFileRef = useRef<File | null>(null);
  const handedOffUrlsRef = useRef<Set<string>>(new Set());
  const previewUrlRef = useRef<string | null>(null);
  const lyricsTextRef = useRef('');
  const runIdRef = useRef(0);

  const [decodedSong, setDecodedSong] = useState<DecodedSongForWhisper | null>(null);
  const [lyricsText, setLyricsText] = useState('');
  const [isRunning, setIsRunning] = useState(false);

  // Per-stage status
  const [decodeStage, setDecodeStage] = useState<StageState>('idle');
  const [beatStage, setBeatStage] = useState<StageState>('idle');
  const [whisperStage, setWhisperStage] = useState<StageState>('idle');
  const [whisperSource, setWhisperSource] = useState<'idle' | 'groq' | 'local'>('idle');
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);

  // Whisper download / transcription progress
  const [whisperPct, setWhisperPct] = useState(0);
  const [whisperMessage, setWhisperMessage] = useState('');
  const [whisperFile, setWhisperFile] = useState('');
  const [whisperBytes, setWhisperBytes] = useState<{ loaded?: number; total?: number }>({});

  // Results
  const [bpm, setBpm] = useState<number>(0);
  const [beats, setBeats] = useState<number[]>([]);
  const [beatText, setBeatText] = useState('');
  const [rows, setRows] = useState<SyncedLyricRow[]>([]);
  const [hasSyncedOnce, setHasSyncedOnce] = useState(false);
  const [rawChunksCount, setRawChunksCount] = useState<number | null>(null);

  // Messages
  const [error, setError] = useState<string | null>(null);
  const [whisperWarning, setWhisperWarning] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    lyricsTextRef.current = lyricsText;
  }, [lyricsText]);

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const revokeIfOwned = useCallback((url: string | null) => {
    if (url && !handedOffUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    return () => {
      runIdRef.current++;
      terminateWorker();
      revokeIfOwned(previewUrlRef.current);
      previewUrlRef.current = null;
    };
  }, [revokeIfOwned, terminateWorker]);

  const runWhisperInWorker = useCallback(
    (mono16k: Float32Array, currentRunId: number): Promise<WhisperWordChunk[]> => {
      terminateWorker();
      return new Promise<WhisperWordChunk[]>((resolve, reject) => {
        let worker: Worker;
        try {
          worker = new Worker(
            new URL('../workers/whisperSync.worker.ts', import.meta.url),
            { type: 'module' },
          );
        } catch (err) {
          reject(
            err instanceof Error
              ? new Error(`Gagal memulai Web Worker Whisper: ${err.message}`)
              : new Error('Browser tidak mendukung Web Worker modul untuk Whisper.'),
          );
          return;
        }

        workerRef.current = worker;

        worker.onmessage = (ev: MessageEvent<WorkerMessage>) => {
          if (currentRunId !== runIdRef.current) return;
          const msg = ev.data;
          if (!msg) return;

          if (msg.type === 'progress') {
            if (msg.stage === 'transcribing') {
              setWhisperPct(100);
              setWhisperFile('');
              setWhisperBytes({});
              setWhisperMessage(
                msg.message || 'Mentranskripsi lagu & menghitung detik tiap kata...',
              );
              return;
            }
            if (typeof msg.progress === 'number' && Number.isFinite(msg.progress)) {
              setWhisperPct(Math.max(0, Math.min(100, msg.progress)));
            }
            if (msg.file) setWhisperFile(msg.file);
            if (typeof msg.loaded === 'number' || typeof msg.total === 'number') {
              setWhisperBytes({ loaded: msg.loaded, total: msg.total });
            }
            if (msg.status === 'done') {
              setWhisperMessage(
                `Berkas model siap${msg.file ? `: ${msg.file}` : ''}.`,
              );
            } else if (msg.status === 'initiate') {
              setWhisperMessage(
                `Mengunduh${msg.file ? `: ${msg.file}` : ' model Whisper...'}`,
              );
            } else if (msg.message) {
              setWhisperMessage(msg.message);
            }
            return;
          }

          if (msg.type === 'done') {
            terminateWorker();
            resolve(Array.isArray(msg.chunks) ? msg.chunks : []);
            return;
          }

          if (msg.type === 'error') {
            terminateWorker();
            reject(new Error(msg.message || 'Gagal memproses audio dengan Whisper.'));
          }
        };

        worker.onerror = (ev) => {
          if (currentRunId !== runIdRef.current) return;
          terminateWorker();
          reject(
            new Error(
              ev.message
                ? `Kesalahan Web Worker Whisper: ${ev.message}`
                : 'Web Worker Whisper berhenti tiba-tiba. Periksa koneksi & memori browser.',
            ),
          );
        };

        const audioCopy = new Float32Array(mono16k);
        worker.postMessage({ type: 'transcribe', audio: audioCopy }, [
          audioCopy.buffer,
        ]);
      });
    },
    [terminateWorker],
  );

  const pushLiveStoryUpdate = useCallback(
    (
      nextRows: SyncedLyricRow[],
      nextBeats: number[],
      song: DecodedSongForWhisper | null,
    ) => {
      if (!song) return;
      onAutoSyncUpdate({
        title: cleanSongTitle(song.asset.fileName),
        duration: song.durationSeconds,
        rows: nextRows,
        beats: nextBeats,
      });
    },
    [onAutoSyncUpdate],
  );

  const tryGroqServerTranscription = useCallback(
    async (
      file: File,
      currentRunId: number,
    ): Promise<
      | { ok: true; chunks: WhisperWordChunk[] }
      | { ok: false; reason: string; aborted?: boolean }
    > => {
      const MAX_BYTES = 24 * 1024 * 1024;
      if (file.size > MAX_BYTES) {
        return { ok: false, reason: 'Ukuran file > 24 MB (batas Groq API).' };
      }

      const controller = new AbortController();
      abortRef.current = controller;
      const lower = file.name.toLowerCase();
      const contentType =
        file.type && (file.type.includes('mpeg') || file.type.includes('mp3') || file.type.includes('wav'))
          ? file.type
          : lower.endsWith('.wav')
            ? 'audio/wav'
            : 'audio/mpeg';
      const safeName = file.name.replace(/[^\x20-\x7E]/g, '_').slice(0, 80) || 'audio.mp3';

      try {
        const res = await fetch('/api/audio/transcribe', {
          method: 'POST',
          headers: {
            'Content-Type': contentType,
            'X-Audio-Filename': safeName,
          },
          body: file,
          signal: controller.signal,
        });

        if (currentRunId !== runIdRef.current) {
          return { ok: false, reason: 'Dibatalkan.', aborted: true };
        }

        const data = (await res.json().catch(() => null)) as {
          chunks?: WhisperWordChunk[];
          error?: { message?: string };
        } | null;

        if (!res.ok) {
          const msg = data?.error?.message || `Groq server gagal (HTTP ${res.status}).`;
          return { ok: false, reason: msg };
        }

        const chunks = Array.isArray(data?.chunks) ? data.chunks : [];
        if (chunks.length === 0) {
          return { ok: false, reason: 'Groq tidak mengembalikan timestamp kata.' };
        }

        return { ok: true, chunks };
      } catch (err) {
        if (controller.signal.aborted || currentRunId !== runIdRef.current) {
          return { ok: false, reason: 'Dibatalkan.', aborted: true };
        }
        return {
          ok: false,
          reason:
            err instanceof Error
              ? `Tidak dapat menghubungi server transkripsi: ${err.message}`
              : 'Koneksi ke server transkripsi gagal.',
        };
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [],
  );

  const runAutoSyncPipeline = useCallback(
    async (song: DecodedSongForWhisper, sourceFile: File | null) => {
      const currentRunId = ++runIdRef.current;
      setIsRunning(true);
      setError(null);
      setWhisperWarning(null);
      setStatusNotice(null);
      setRawChunksCount(null);
      setFallbackReason(null);

      setBeatStage('running');
      setWhisperStage('running');
      setWhisperSource('groq');
      setWhisperPct(0);
      setWhisperFile('');
      setWhisperBytes({});
      setWhisperMessage('Mencoba Groq API (whisper-large-v3) lewat server...');

      // Run Beat Detection (Web Audio lowpass 150 Hz) and Transcription (Groq -> local Whisper fallback) in PARALLEL
      const beatPromise = detectBeatsWebAudio(song.asset.buffer).then((res) => {
        if (currentRunId === runIdRef.current) {
          setBeatStage('done');
          setBpm(res.bpm);
          setBeats(res.beats);
          setBeatText(res.beats.join(', '));
        }
        return res;
      });

      const transcriptionPromise = (async (): Promise<{
        chunks: WhisperWordChunk[];
        source: 'groq' | 'local';
        fallbackNote: string | null;
      }> => {
        let localFallbackReason = 'File asli tidak tersedia untuk dikirim ke server.';
        if (sourceFile) {
          const groqRes = await tryGroqServerTranscription(sourceFile, currentRunId);
          if (groqRes.ok) {
            return { chunks: groqRes.chunks, source: 'groq', fallbackNote: null };
          }
          if (groqRes.aborted) {
            throw new Error('Dibatalkan.');
          }
          localFallbackReason = groqRes.reason;
        }

        if (currentRunId !== runIdRef.current) {
          throw new Error('Dibatalkan.');
        }

        setWhisperSource('local');
        setFallbackReason(localFallbackReason);
        setWhisperPct(0);
        setWhisperFile('');
        setWhisperBytes({});
        setWhisperMessage(
          `Beralih ke Whisper lokal (cadangan): ${localFallbackReason}`,
        );

        const localChunks = await runWhisperInWorker(song.mono16k, currentRunId);
        return {
          chunks: localChunks,
          source: 'local',
          fallbackNote: localFallbackReason,
        };
      })();

      const [beatSettled, whisperSettled] = await Promise.allSettled([
        beatPromise,
        transcriptionPromise,
      ]);

      if (currentRunId !== runIdRef.current) return;

      const finalBeats =
        beatSettled.status === 'fulfilled' ? beatSettled.value.beats : [];
      const finalBpm =
        beatSettled.status === 'fulfilled' ? beatSettled.value.bpm : 0;

      if (beatSettled.status === 'rejected') {
        setBeatStage('error');
      } else {
        setBeatStage('done');
        setBpm(finalBpm);
        setBeats(finalBeats);
        setBeatText(finalBeats.join(', '));
      }

      let finalRows: SyncedLyricRow[] = [];
      let localWarning: string | null = null;
      let usedSource: 'groq' | 'local' = 'local';
      let usedFallbackNote: string | null = null;
      const userLyrics = lyricsTextRef.current;

      if (whisperSettled.status === 'fulfilled') {
        const { chunks, source, fallbackNote } = whisperSettled.value;
        usedSource = source;
        usedFallbackNote = fallbackNote;
        setWhisperSource(source);
        setFallbackReason(fallbackNote);
        setRawChunksCount(chunks.length);
        finalRows = alignLyricsToWhisperWords(
          userLyrics,
          chunks,
          song.durationSeconds,
        );
        if (finalRows.length === 0) {
          setWhisperStage('error');
          localWarning =
            'Transkripsi tidak mendeteksi vokal yang jelas. Beat tetap dipakai — silakan isi baris lirik manual di tabel bawah.';
        } else {
          setWhisperStage('done');
          setWhisperMessage(
            source === 'groq'
              ? `Selesai via Groq whisper-large-v3 · ${chunks.length} kata.`
              : `Selesai via Whisper lokal (cadangan) · ${chunks.length} kata.`,
          );
        }
      } else {
        setWhisperStage('error');
        const reason =
          whisperSettled.reason instanceof Error
            ? whisperSettled.reason.message
            : 'Gagal menjalankan Whisper.';
        localWarning = `${reason} Beat tetap dipakai — silakan isi baris lirik manual di tabel bawah.`;

        const manualLines = userLyrics
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        if (manualLines.length > 0) {
          finalRows = alignLyricsToWhisperWords(
            userLyrics,
            [],
            song.durationSeconds,
          );
        }
      }

      setRows(finalRows);
      setWhisperWarning(localWarning);
      setHasSyncedOnce(true);
      setIsRunning(false);

      const syncData: AutoSyncData = {
        title: cleanSongTitle(song.asset.fileName),
        duration: song.durationSeconds,
        rows: finalRows,
        beats: finalBeats,
      };

      handedOffUrlsRef.current.add(song.asset.url);
      onAutoSyncComplete({
        asset: song.asset,
        data: syncData,
        fileName: song.asset.fileName,
        autoPlay: true,
      });

      const sourceLabel =
        whisperSettled.status === 'fulfilled'
          ? usedSource === 'groq'
            ? 'Groq whisper-large-v3'
            : `Whisper lokal cadangan${usedFallbackNote ? ` (${usedFallbackNote})` : ''}`
          : 'beat saja';

      setStatusNotice(
        `Sinkron otomatis selesai via ${sourceLabel}: ${finalRows.length} baris, ${finalBeats.length} beat${
          finalBpm > 0 ? ` (${finalBpm} BPM)` : ''
        }. JSON dimuat ke Naskah & JSON dan diputar bersama lagu.`,
      );
    },
    [onAutoSyncComplete, runWhisperInWorker, tryGroqServerTranscription],
  );

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    runIdRef.current++;
    terminateWorker();
    setIsRunning(false);
    setError(null);
    setWhisperWarning(null);
    setStatusNotice(null);

    if (!isSupportedSongFile(file.name, file.type)) {
      setError('Format lagu tidak didukung. Pilih file MP3 atau WAV.');
      return;
    }

    setDecodeStage('running');
    setBeatStage('idle');
    setWhisperStage('idle');

    try {
      const next = await decodeSongToMono16k(file);
      revokeIfOwned(previewUrlRef.current);
      previewUrlRef.current = next.asset.url;
      sourceFileRef.current = file;
      setDecodedSong(next);
      setDecodeStage('done');
      await runAutoSyncPipeline(next, file);
    } catch (err) {
      setDecodeStage('error');
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file audio. Pastikan file MP3/WAV tidak rusak.',
      );
    }
  };

  const handleCancel = () => {
    runIdRef.current++;
    terminateWorker();
    setIsRunning(false);
    setWhisperStage('error');
    setWhisperWarning(
      'Proses transkripsi dibatalkan. Beat yang sudah terdeteksi tetap dapat dipakai.',
    );
  };

  const handleRemoveSong = () => {
    runIdRef.current++;
    terminateWorker();
    setIsRunning(false);
    revokeIfOwned(previewUrlRef.current);
    previewUrlRef.current = null;
    sourceFileRef.current = null;
    setDecodedSong(null);
    setDecodeStage('idle');
    setBeatStage('idle');
    setWhisperStage('idle');
    setWhisperSource('idle');
    setFallbackReason(null);
    setBpm(0);
    setBeats([]);
    setBeatText('');
    setRows([]);
    setRawChunksCount(null);
    setHasSyncedOnce(false);
    setError(null);
    setWhisperWarning(null);
    setStatusNotice(null);
  };

  const handlePrimaryClick = () => {
    if (disabled || isRunning || decodeStage === 'running') return;
    if (decodedSong && hasSyncedOnce) {
      void runAutoSyncPipeline(decodedSong, sourceFileRef.current);
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleUpdateRowTime = (id: string, rawVal: string) => {
    const parsed = Number(rawVal);
    const time = Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(2)) : 0;
    setRows((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, time } : r));
      pushLiveStoryUpdate(next, beats, decodedSong);
      return next;
    });
  };

  const handleUpdateRowText = (id: string, text: string) => {
    setRows((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, text } : r));
      pushLiveStoryUpdate(next, beats, decodedSong);
      return next;
    });
  };

  const handleDeleteRow = (id: string) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      pushLiveStoryUpdate(next, beats, decodedSong);
      return next;
    });
  };

  const handleAddRow = () => {
    setRows((prev) => {
      const lastTime = prev.length > 0 ? prev[prev.length - 1].time : 0;
      const nextTime = Number(
        Math.min(
          decodedSong ? decodedSong.durationSeconds : lastTime + 2,
          lastTime + 2,
        ).toFixed(2),
      );
      const next: SyncedLyricRow[] = [
        ...prev,
        {
          id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: '',
          time: nextTime,
          matched: false,
        },
      ];
      return next;
    });
  };

  const handleSortRows = () => {
    setRows((prev) => {
      const next = enforceSortedTimestamps(prev);
      pushLiveStoryUpdate(next, beats, decodedSong);
      return next;
    });
  };

  const handleBeatTextChange = (raw: string) => {
    setBeatText(raw);
    const maxDur = decodedSong ? decodedSong.durationSeconds : undefined;
    const nextBeats = normalizeBeatList(parseBeatText(raw), maxDur);
    setBeats(nextBeats);
    pushLiveStoryUpdate(rows, nextBeats, decodedSong);
  };

  const renderStageIcon = (state: StageState) => {
    if (state === 'running') {
      return <Loader2 className="w-3.5 h-3.5 text-[#34d399] animate-spin shrink-0" aria-hidden="true" />;
    }
    if (state === 'done') {
      return <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399] shrink-0" aria-hidden="true" />;
    }
    if (state === 'error') {
      return <AlertTriangle className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" aria-hidden="true" />;
    }
    return <span className="w-3.5 h-3.5 rounded-full border border-[#475569] shrink-0" aria-hidden="true" />;
  };

  const showProgress =
    decodeStage !== 'idle' || beatStage !== 'idle' || whisperStage !== 'idle';

  return (
    <div
      data-testid="song-sync-section"
      className="rounded-xl bg-[#14171c] border border-[#2d4a3a] p-4 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[#f3f4f6] flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-[#6ee7b7] shrink-0" aria-hidden="true" />
            <span>Sinkron Otomatis</span>
          </h3>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            Unggah MP3/WAV — deteksi beat (150 Hz, 10 ms, BPM) dan transkripsi Groq API (
            <span className="font-mono text-[#7dd3fc]">whisper-large-v3</span> lewat server, dengan
            cadangan Whisper lokal WASM) berjalan bersamaan. JSON otomatis mengikuti{' '}
            <span className="font-semibold text-[#a7f3d0]">{activeTargetLabel}</span>, dimuat ke
            pratinjau, dan diputar bersama lagu.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
          aria-label="Pilih file lagu MP3 atau WAV untuk Sinkron Otomatis"
          className="hidden"
          onChange={(e) => void handleFileChange(e)}
        />

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="btn-auto-sync"
            onClick={handlePrimaryClick}
            disabled={disabled || isRunning || decodeStage === 'running'}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#10b981] text-[#052e16] text-xs font-bold hover:bg-[#34d399] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isRunning || decodeStage === 'running' ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : decodedSong && hasSyncedOnce ? (
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Wand2 className="w-4 h-4" aria-hidden="true" />
            )}
            {decodeStage === 'running'
              ? 'Mendekode...'
              : isRunning
                ? 'Menyinkronkan...'
                : 'Sinkron Otomatis'}
          </button>

          {decodedSong && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || isRunning || decodeStage === 'running'}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#262b33] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Ganti Lagu
            </button>
          )}

          {isRunning && (
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#2a1517] border border-[#7f2d32] text-xs font-semibold text-[#fecaca] hover:bg-[#381c1f] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              Batal
            </button>
          )}

          {decodedSong && !isRunning && (
            <button
              type="button"
              onClick={handleRemoveSong}
              disabled={disabled}
              aria-label="Hapus lagu sinkron otomatis"
              className="min-h-[44px] inline-flex items-center justify-center px-3 py-2 rounded-lg bg-[#2a1517] border border-[#7f2d32] text-xs font-semibold text-[#fecaca] hover:bg-[#381c1f] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Optional pasted lyrics used before upload or re-sync */}
      <div className="space-y-1.5">
        <label
          htmlFor="auto-sync-lyrics"
          className="block text-xs font-medium text-[#cbd5e1]"
        >
          Lirik opsional (jika diisi, teks ini dipakai dan waktunya diambil dari Whisper)
        </label>
        <textarea
          id="auto-sync-lyrics"
          data-testid="auto-sync-lyrics-input"
          rows={3}
          value={lyricsText}
          onChange={(e) => setLyricsText(e.target.value)}
          disabled={disabled || isRunning}
          placeholder={
            'Kosongkan agar baris disusun otomatis (maks 24 karakter, potong di jeda > 0.6 dtk),\natau tempel lirik per baris sebelum unggah lagu.'
          }
          className="w-full rounded-lg bg-[#101216] border border-[#2c323b] px-3 py-2 text-xs font-mono leading-relaxed text-[#f3f4f6] placeholder:text-[#64748b] focus:outline-none focus:border-[#6ee7b7] disabled:opacity-45 resize-y"
        />
      </div>

      {/* Fatal decode / format error */}
      {error && (
        <div
          role="alert"
          data-testid="song-sync-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-4 py-3 flex items-start gap-2.5 text-[#fecaca]"
        >
          <AlertTriangle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed">{error}</p>
        </div>
      )}

      {/* Non-fatal Whisper warning (beats still preserved) */}
      {whisperWarning && (
        <div
          role="status"
          data-testid="song-sync-warning"
          className="rounded-lg bg-[#251f11] border border-[#6b531b] px-4 py-3 flex items-start gap-2.5 text-[#fde68a]"
        >
          <AlertTriangle className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed">{whisperWarning}</p>
        </div>
      )}

      {/* Success notice */}
      {statusNotice && (
        <div
          role="status"
          data-testid="song-sync-success"
          className="rounded-lg bg-[#13241b] border border-[#2f664b] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[#a7f3d0]"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <CheckCircle2 className="w-4 h-4 text-[#34d399] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed">{statusNotice}</p>
          </div>
          <button
            type="button"
            onClick={onReplayWithSong}
            disabled={disabled}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#163626] border border-[#2f664b] text-xs font-semibold text-[#a7f3d0] hover:bg-[#1c4430] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Putar Ulang
          </button>
        </div>
      )}

      {/* Loaded song metadata */}
      {decodedSong && (
        <div className="rounded-lg bg-[#101216] border border-[#2c323b] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 font-medium text-[#e5e7eb] truncate">
            <Music className="w-4 h-4 text-[#6ee7b7] shrink-0" aria-hidden="true" />
            <span className="truncate">{decodedSong.asset.fileName}</span>
          </span>
          <span className="font-mono tabular-nums text-[#9aa3ad] shrink-0">
            {formatDurationSeconds(decodedSong.durationSeconds)} ·{' '}
            {formatBytes(decodedSong.asset.sizeBytes)}
          </span>
        </div>
      )}

      {/* Per-stage live progress panel */}
      {showProgress && (
        <div
          data-testid="song-sync-progress"
          className="rounded-lg bg-[#101216] border border-[#2c323b] p-3.5 space-y-2.5"
        >
          <div className="flex items-center gap-2 text-xs text-[#e5e7eb]">
            {renderStageIcon(decodeStage)}
            <span className="flex-1 truncate">Dekode audio (mono 16 kHz &amp; Web Audio)</span>
            <span className="text-[11px] font-mono text-[#94a3b8]">
              {decodeStage === 'running'
                ? 'Berjalan...'
                : decodeStage === 'done'
                  ? 'Selesai'
                  : decodeStage === 'error'
                    ? 'Gagal'
                    : 'Menunggu'}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#e5e7eb]">
            {renderStageIcon(beatStage)}
            <span className="flex-1 truncate">
              Deteksi beat (lowpass 150 Hz, 10 ms, autokorelasi BPM)
            </span>
            <span className="text-[11px] font-mono text-[#94a3b8]">
              {beatStage === 'running'
                ? 'Berjalan...'
                : beatStage === 'done'
                  ? `${bpm > 0 ? `${bpm} BPM · ` : ''}${beats.length} beat`
                  : beatStage === 'error'
                    ? 'Gagal'
                    : 'Menunggu'}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#e5e7eb]">
              {whisperSource === 'groq' && whisperStage === 'running' ? (
                <Cloud className="w-3.5 h-3.5 text-[#7dd3fc] animate-pulse shrink-0" aria-hidden="true" />
              ) : (
                renderStageIcon(whisperStage)
              )}
              <span className="flex-1 truncate">
                {whisperSource === 'groq'
                  ? 'Transkripsi Groq API (whisper-large-v3, server)'
                  : whisperSource === 'local'
                    ? 'Whisper lokal (cadangan WASM, bahasa Indonesia)'
                    : 'Transkripsi (Groq whisper-large-v3 / cadangan lokal)'}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#94a3b8]">
                {whisperStage === 'running'
                  ? whisperSource === 'groq'
                    ? 'Mengirim...'
                    : `${Math.round(whisperPct)}%`
                  : whisperStage === 'done'
                    ? `${whisperSource === 'groq' ? 'Groq' : 'Lokal'}${
                        rawChunksCount !== null ? ` · ${rawChunksCount} kata` : ''
                      }`
                    : whisperStage === 'error'
                      ? 'Gagal (beat tetap dipakai)'
                      : 'Menunggu'}
              </span>
            </div>

            {fallbackReason && whisperSource === 'local' && (
              <p className="pl-5 text-[11px] text-[#fde68a]">
                Memakai Whisper lokal karena: {fallbackReason}
              </p>
            )}

            {whisperStage === 'running' && whisperSource === 'local' && (
              <>
                <div className="w-full h-1.5 rounded-full bg-[#1e293b] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      whisperPct >= 100
                        ? 'bg-[#34d399] animate-pulse w-full'
                        : 'bg-[#10b981]'
                    }`}
                    style={
                      whisperPct >= 100
                        ? undefined
                        : { width: `${Math.max(4, Math.min(100, whisperPct))}%` }
                    }
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#94a3b8]">
                  <span className="truncate">{whisperFile || whisperMessage}</span>
                  {typeof whisperBytes.loaded === 'number' &&
                    typeof whisperBytes.total === 'number' &&
                    whisperBytes.total > 0 && (
                      <span className="font-mono tabular-nums shrink-0">
                        {formatBytes(whisperBytes.loaded)} / {formatBytes(whisperBytes.total)}
                      </span>
                    )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Results: BPM + Beat timestamps + Editable detik | baris table */}
      {hasSyncedOnce && (
        <div className="space-y-4 pt-1">
          {/* BPM & Beat list */}
          <div className="rounded-lg bg-[#101216] border border-[#2c323b] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#e5e7eb]">
                <Activity className="w-4 h-4 text-[#6ee7b7]" aria-hidden="true" />
                <span>Deteksi Beat &amp; Tempo</span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                <span data-testid="auto-sync-bpm" className="text-[#6ee7b7] font-bold">
                  {bpm > 0 ? `${bpm} BPM` : '— BPM'}
                </span>
                <span className="text-[#94a3b8]">{beats.length} beat</span>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#94a3b8]">
                Daftar detik beat (pisahkan koma — edit langsung memperbarui JSON &amp; pratinjau)
              </span>
              <textarea
                data-testid="auto-sync-beats-input"
                rows={2}
                value={beatText}
                onChange={(e) => handleBeatTextChange(e.target.value)}
                disabled={disabled}
                placeholder="0.52, 1.04, 1.56, 2.08"
                className="w-full rounded-lg bg-[#16191f] border border-[#2c323b] px-2.5 py-2 text-[11px] font-mono tabular-nums text-[#cbd5e1] focus:outline-none focus:border-[#6ee7b7] disabled:opacity-45 resize-y"
              />
            </label>
          </div>

          {/* Editable detik | baris table */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#e5e7eb]">
                  Tabel detik | baris ({rows.length} baris)
                </p>
                <p className="text-[11px] text-[#94a3b8]">
                  Setiap editan langsung memperbarui JSON di Naskah &amp; JSON serta pratinjau.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSortRows}
                  disabled={disabled || rows.length < 2}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1c2026] border border-[#2c323b] text-[11px] font-medium text-[#cbd5e1] hover:bg-[#262b33] disabled:opacity-45 cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                  Urutkan
                </button>
                <button
                  type="button"
                  data-testid="btn-add-sync-row"
                  onClick={handleAddRow}
                  disabled={disabled}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1c2026] border border-[#2c323b] text-[11px] font-medium text-[#a7f3d0] hover:bg-[#262b33] disabled:opacity-45 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Tambah Baris
                </button>
              </div>
            </div>

            {rows.length === 0 ? (
              <p className="text-xs text-[#94a3b8] rounded-lg border border-dashed border-[#2c3440] px-3.5 py-4 text-center">
                Belum ada baris lirik. Klik <strong className="text-[#a7f3d0]">Tambah Baris</strong>{' '}
                untuk mengisi lirik manual (beat tetap aktif di JSON dan pratinjau).
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#2c323b] bg-[#101216]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#262b31] text-[11px] text-[#94a3b8]">
                      <th className="py-2 px-2.5 font-medium w-28">detik</th>
                      <th className="py-2 px-2.5 font-medium">baris</th>
                      <th className="py-2 px-2 w-10" aria-label="Hapus" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1f242b]">
                    {rows.map((row, idx) => (
                      <tr key={row.id} className="align-middle">
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            value={row.time}
                            disabled={disabled}
                            aria-label={`Detik baris ${idx + 1}`}
                            onChange={(e) => handleUpdateRowTime(row.id, e.target.value)}
                            className="w-full rounded bg-[#16191f] border border-[#2c323b] px-2 py-1.5 text-xs font-mono tabular-nums text-[#f3f4f6] focus:outline-none focus:border-[#6ee7b7] disabled:opacity-45"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.text}
                            disabled={disabled}
                            placeholder="Ketik baris lirik..."
                            aria-label={`Baris ${idx + 1}`}
                            onChange={(e) => handleUpdateRowText(row.id, e.target.value)}
                            className="w-full min-w-[140px] rounded bg-[#16191f] border border-[#2c323b] px-2.5 py-1.5 text-xs font-mono text-[#f3f4f6] focus:outline-none focus:border-[#6ee7b7] disabled:opacity-45"
                          />
                        </td>
                        <td className="py-1.5 px-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            disabled={disabled}
                            aria-label={`Hapus baris ${idx + 1}`}
                            className="p-1.5 rounded text-[#94a3b8] hover:text-[#fca5a5] hover:bg-[#2a1517] disabled:opacity-45 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
