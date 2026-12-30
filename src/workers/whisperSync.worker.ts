import { env, pipeline } from '@huggingface/transformers';

const WHISPER_MODEL_ID = 'onnx-community/whisper-base_timestamped';

env.allowLocalModels = false;

interface WorkerTranscribeRequest {
  type: 'transcribe';
  audio: Float32Array;
}

type ProgressPayload = {
  status?: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
};

type AsrPipelineFn = (
  audio: Float32Array,
  options: {
    language: string;
    return_timestamps: 'word';
    chunk_length_s: number;
    stride_length_s: number;
  },
) => Promise<{
  text?: string;
  chunks?: Array<{ text?: string; timestamp?: [number | null, number | null] }>;
}>;

let cachedTranscriber: AsrPipelineFn | null = null;

function formatFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Error tidak diketahui.');
  const lower = raw.toLowerCase();
  if (lower.includes('fetch') || lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Gagal mengunduh model Whisper. Periksa koneksi internet Anda lalu coba lagi.';
  }
  if (lower.includes('wasm') || lower.includes('webassembly')) {
    return 'Mesin WASM tidak dapat dijalankan di browser ini. Coba perbarui browser atau tutup tab berat lainnya.';
  }
  if (lower.includes('memory') || lower.includes('oom') || lower.includes('allocation')) {
    return 'Memori browser tidak cukup untuk memproses lagu ini. Coba potong durasi lagu lebih pendek.';
  }
  return `Gagal memproses audio dengan Whisper: ${raw}`;
}

async function getTranscriber(): Promise<AsrPipelineFn> {
  if (cachedTranscriber) return cachedTranscriber;

  self.postMessage({
    type: 'progress',
    stage: 'loading_model',
    message: 'Menyiapkan model Whisper (onnx-community/whisper-base_timestamped)...',
    progress: 0,
  });

  const asr = await pipeline('automatic-speech-recognition', WHISPER_MODEL_ID, {
    device: 'wasm',
    progress_callback: (info: ProgressPayload) => {
      const pct =
        typeof info.progress === 'number' && Number.isFinite(info.progress)
          ? Math.max(0, Math.min(100, info.progress))
          : undefined;
      self.postMessage({
        type: 'progress',
        stage: 'loading_model',
        status: info.status ?? 'progress',
        file: info.file ?? '',
        progress: pct,
        loaded: info.loaded,
        total: info.total,
      });
    },
  });

  cachedTranscriber = asr as unknown as AsrPipelineFn;
  return cachedTranscriber;
}

self.addEventListener('message', async (event: MessageEvent<WorkerTranscribeRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'transcribe') return;

  try {
    if (!(msg.audio instanceof Float32Array) || msg.audio.length === 0) {
      throw new Error('Data audio mono 16 kHz kosong.');
    }

    const transcriber = await getTranscriber();

    self.postMessage({
      type: 'progress',
      stage: 'transcribing',
      message: 'Mentranskripsi lagu & menghitung detik tiap kata...',
      progress: 100,
    });

    const output = await transcriber(msg.audio, {
      language: 'indonesian',
      return_timestamps: 'word',
      chunk_length_s: 30,
      stride_length_s: 5,
    });

    const chunks = Array.isArray(output?.chunks)
      ? output.chunks.map((c) => ({
          text: String(c?.text ?? ''),
          timestamp: (Array.isArray(c?.timestamp)
            ? [c.timestamp[0] ?? null, c.timestamp[1] ?? null]
            : [null, null]) as [number | null, number | null],
        }))
      : [];

    self.postMessage({
      type: 'done',
      text: String(output?.text ?? ''),
      chunks,
    });
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: formatFriendlyError(err),
    });
  }
});
