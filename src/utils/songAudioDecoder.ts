import { decodeAudioFile, mixBufferToMono, type NarratorAudioAsset } from './audioProcessor';
import { resampleLinear } from './audioHelpers';

export const WHISPER_SAMPLE_RATE = 16_000;

export interface DecodedSongForWhisper {
  asset: NarratorAudioAsset;
  mono16k: Float32Array;
  sampleRate: 16000;
  durationSeconds: number;
}

export function isSupportedSongFile(fileName: string, mimeType: string): boolean {
  const lower = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();
  return (
    lower.endsWith('.mp3') ||
    lower.endsWith('.wav') ||
    mime === 'audio/mpeg' ||
    mime === 'audio/mp3' ||
    mime === 'audio/wav' ||
    mime === 'audio/x-wav' ||
    mime === 'audio/wave'
  );
}

/**
 * Decodes an MP3 or WAV file into both a NarratorAudioAsset (for Studio preview & MP4 AAC muxing)
 * and a mono 16 kHz Float32Array PCM buffer ready for Whisper transcription.
 */
export async function decodeSongToMono16k(file: File): Promise<DecodedSongForWhisper> {
  if (!isSupportedSongFile(file.name, file.type)) {
    throw new Error('Format lagu belum didukung. Unggah file MP3 atau WAV.');
  }

  const asset = await decodeAudioFile(file);
  const srcBuffer = asset.buffer;
  const targetLength = Math.max(1, Math.ceil(srcBuffer.duration * WHISPER_SAMPLE_RATE));

  let mono16k: Float32Array;
  const OfflineCtx =
    typeof window !== 'undefined'
      ? window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext
      : undefined;

  if (OfflineCtx) {
    try {
      const offline = new OfflineCtx(1, targetLength, WHISPER_SAMPLE_RATE);
      const source = offline.createBufferSource();
      source.buffer = srcBuffer;
      source.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      mono16k = new Float32Array(rendered.getChannelData(0));
    } catch {
      const mono = mixBufferToMono(srcBuffer);
      mono16k = resampleLinear(mono, srcBuffer.sampleRate, WHISPER_SAMPLE_RATE);
    }
  } else {
    const mono = mixBufferToMono(srcBuffer);
    mono16k = resampleLinear(mono, srcBuffer.sampleRate, WHISPER_SAMPLE_RATE);
  }

  return {
    asset,
    mono16k,
    sampleRate: WHISPER_SAMPLE_RATE,
    durationSeconds: srcBuffer.duration,
  };
}
