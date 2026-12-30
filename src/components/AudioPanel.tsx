import { useRef, type ChangeEvent, type RefObject } from 'react';
import {
  AlertTriangle,
  Mic,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  compareAudioVideoDuration,
  formatDurationSeconds,
} from '../utils/audioHelpers';
import { formatBytes } from '../utils/renderMath';
import { AudioSplitter } from './AudioSplitter';
import { SongSyncPanel } from './SongSyncPanel';
import type { NarratorAudioAsset, SfxAudioClip } from '../utils/audioProcessor';
import type { StorySegmentMatch } from '../utils/audioSplitter';
import type { AutoSyncData } from '../utils/songSync';
import type { Story } from '../types/story';

interface AudioPanelProps {
  audioAsset: NarratorAudioAsset | null;
  effectiveAudioUrl: string | null;
  effectiveAudioDuration: number;
  isArranged: boolean;
  arrangeNotice: string | null;
  story: Story;
  videoDurationSeconds: number;
  audioError: string | null;
  isDecoding: boolean;
  sfxClips: SfxAudioClip[];
  sfxError: string | null;
  isDecodingSfx: boolean;
  disabled: boolean;
  audioRef: RefObject<HTMLAudioElement | null>;
  registerSfxAudioRef: (id: string, el: HTMLAudioElement | null) => void;
  onUploadFile: (file: File) => void;
  onRemoveAudio: () => void;
  onUploadSfxFile: (file: File) => void;
  onUpdateSfxClip: (
    id: string,
    patch: Partial<Pick<SfxAudioClip, 'startSeconds' | 'volume' | 'muted'>>,
  ) => void;
  onRemoveSfxClip: (id: string) => void;
  onApplyArrangement: (match: StorySegmentMatch) => void;
  onResetArrangement: () => void;
  onOpenTimeline?: () => void;
  activeTargetLabel?: string;
  onAutoSyncComplete?: (payload: {
    asset: NarratorAudioAsset;
    data: AutoSyncData;
    fileName: string;
    autoPlay: boolean;
  }) => void;
  onAutoSyncUpdate?: (data: AutoSyncData) => void;
  onReplayWithSong?: () => void;
}

export function AudioPanel({
  audioAsset,
  effectiveAudioUrl,
  effectiveAudioDuration,
  isArranged,
  arrangeNotice,
  story,
  videoDurationSeconds,
  audioError,
  isDecoding,
  sfxClips,
  sfxError,
  isDecodingSfx,
  disabled,
  audioRef,
  registerSfxAudioRef,
  onUploadFile,
  onRemoveAudio,
  onUploadSfxFile,
  onUpdateSfxClip,
  onRemoveSfxClip,
  onApplyArrangement,
  onResetArrangement,
  onOpenTimeline,
  activeTargetLabel = 'Mesin aktif',
  onAutoSyncComplete,
  onAutoSyncUpdate,
  onReplayWithSong,
}: AudioPanelProps) {
  const narratorInputRef = useRef<HTMLInputElement | null>(null);
  const sfxInputRef = useRef<HTMLInputElement | null>(null);

  const handleNarratorFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    event.target.value = '';
  };

  const handleSfxFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadSfxFile(file);
    }
    event.target.value = '';
  };

  const comparison = audioAsset
    ? compareAudioVideoDuration(effectiveAudioDuration, videoDurationSeconds)
    : null;

  return (
    <section
      id="audio"
      aria-label="Audio narator dan efek suara SFX"
      className="scroll-mt-20 rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#f3f4f6]">Audio (opsional)</h2>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            Pisahkan suara narator (VO) dan efek suara (SFX). Keduanya berformat MP3, M4A, atau WAV,
            diputar bersamaan saat pratinjau, dan digabung ke MP4 sebagai AAC.
          </p>
        </div>
        {onOpenTimeline && (
          <button
            type="button"
            data-testid="btn-open-timeline-from-audio"
            onClick={onOpenTimeline}
            className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#ffd23f] hover:bg-[#262b33] hover:border-[#6b531b] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mode Timeline</span>
          </button>
        )}
      </div>

      {/* 1. Suara Narator (VO) */}
      <div className="rounded-xl bg-[#14171c] border border-[#3a3320] p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-[#f3f4f6] flex items-center gap-2">
              <Mic className="w-4 h-4 text-[#ffd23f] shrink-0" aria-hidden="true" />
              <span>Suara Narator (VO)</span>
            </h3>
            <p className="text-xs text-[#9aa3ad] leading-relaxed">
              Unggah rekaman suara narator utama untuk dibacakan sepanjang video.
            </p>
          </div>

          <input
            ref={narratorInputRef}
            type="file"
            accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav"
            aria-label="Pilih file audio narator"
            className="hidden"
            onChange={handleNarratorFileChange}
          />

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="btn-upload-narrator"
              onClick={() => narratorInputRef.current?.click()}
              disabled={disabled || isDecoding}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#2a2414] border border-[#6b531b] text-xs font-semibold text-[#fde68a] hover:bg-[#362e19] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              {isDecoding ? 'Membaca...' : audioAsset ? 'Ganti Narator' : 'Unggah Narator'}
            </button>

            {audioAsset && (
              <button
                type="button"
                onClick={onRemoveAudio}
                disabled={disabled}
                aria-label="Hapus audio narator"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2a1517] border border-[#7f2d32] text-xs font-semibold text-[#fecaca] hover:bg-[#381c1f] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Hapus
              </button>
            )}
          </div>
        </div>

        {/* Upload / decode error */}
        {audioError && (
          <div
            role="alert"
            data-testid="audio-error"
            className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-4 py-3 flex items-start gap-2.5 text-[#fecaca]"
          >
            <AlertTriangle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed">{audioError}</p>
          </div>
        )}

        {/* Loaded narrator details, checker player, and side-by-side duration comparison */}
        {audioAsset && comparison && (
          <>
            <div
              data-testid="audio-loaded"
              className="rounded-lg bg-[#101216] border border-[#2c323b] p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-[#e5e7eb] truncate">
                  <Volume2 className="w-4 h-4 text-[#ffd23f] shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {audioAsset.fileName}
                    {isArranged ? ' (susunan adegan)' : ''}
                  </span>
                </span>
                <span className="font-mono tabular-nums text-[#9aa3ad] shrink-0">
                  {formatBytes(audioAsset.sizeBytes)}
                </span>
              </div>

              <audio
                ref={audioRef}
                src={effectiveAudioUrl ?? audioAsset.url}
                controls
                preload="metadata"
                aria-label="Pemutar cek suara narator"
                className="w-full h-10"
              />

              {/* Side-by-side audio vs video duration */}
              <dl className="grid grid-cols-2 gap-4 pt-3 border-t border-[#262b31]">
                <div>
                  <dt className="text-xs text-[#9aa3ad]">
                    {isArranged ? 'Durasi Audio (Susunan)' : 'Durasi Audio'}
                  </dt>
                  <dd
                    data-testid="audio-duration"
                    className="text-sm font-mono tabular-nums text-[#f3f4f6] mt-0.5"
                  >
                    {formatDurationSeconds(comparison.audioSeconds)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#9aa3ad]">Durasi Video (JSON)</dt>
                  <dd
                    data-testid="video-duration"
                    className="text-sm font-mono tabular-nums text-[#f3f4f6] mt-0.5"
                  >
                    {formatDurationSeconds(comparison.videoSeconds)}
                  </dd>
                </div>
              </dl>

              {/* Warning when difference exceeds 1 second */}
              {comparison.needsWarning && comparison.warningMessage && (
                <div
                  role="status"
                  data-testid="audio-duration-warning"
                  className="rounded-lg bg-[#251f11] border border-[#6b531b] px-3.5 py-2.5 flex items-start gap-2.5 text-[#fde68a]"
                >
                  <AlertTriangle className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-xs leading-relaxed">{comparison.warningMessage}</p>
                </div>
              )}
            </div>

            <AudioSplitter
              sourceBuffer={audioAsset.buffer}
              story={story}
              isArranged={isArranged}
              arrangeNotice={arrangeNotice}
              disabled={disabled}
              onApplyArrangement={onApplyArrangement}
              onResetArrangement={onResetArrangement}
            />
          </>
        )}
      </div>

      {/* 2. Efek Suara / SFX (terpisah dari Narator) */}
      <div
        data-testid="sfx-section"
        className="rounded-xl bg-[#14171c] border border-[#24414f] p-4 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-[#f3f4f6] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#7dd3fc] shrink-0" aria-hidden="true" />
              <span>Efek Suara / SFX</span>
            </h3>
            <p className="text-xs text-[#9aa3ad] leading-relaxed">
              Tambahkan efek suara terpisah (whoosh, ketukan pintu, musik latar). Bisa unggah lebih
              dari satu file, atur detik mulai dan volumenya.
            </p>
          </div>

          <input
            ref={sfxInputRef}
            type="file"
            accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav"
            aria-label="Pilih file audio SFX"
            className="hidden"
            onChange={handleSfxFileChange}
          />

          <button
            type="button"
            data-testid="btn-upload-sfx"
            onClick={() => sfxInputRef.current?.click()}
            disabled={disabled || isDecodingSfx}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#162933] border border-[#2d586b] text-xs font-semibold text-[#bae6fd] hover:bg-[#1c3442] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            {isDecodingSfx ? 'Membaca...' : 'Unggah SFX'}
          </button>
        </div>

        {sfxError && (
          <div
            role="alert"
            data-testid="sfx-error"
            className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-4 py-3 flex items-start gap-2.5 text-[#fecaca]"
          >
            <AlertTriangle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed">{sfxError}</p>
          </div>
        )}

        {sfxClips.length === 0 ? (
          <p className="text-xs text-[#7c8794] rounded-lg border border-dashed border-[#2c3440] px-3.5 py-3 text-center">
            Belum ada SFX. Klik <strong className="text-[#bae6fd]">Unggah SFX</strong> untuk
            menambahkan efek suara (opsional).
          </p>
        ) : (
          <ul className="space-y-3" aria-label="Daftar klip SFX">
            {sfxClips.map((clip, idx) => (
              <li
                key={clip.id}
                data-testid="sfx-clip-item"
                className="rounded-lg bg-[#101216] border border-[#2c323b] p-3.5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-medium text-[#e5e7eb] flex items-center gap-2 truncate">
                      <Sparkles className="w-3.5 h-3.5 text-[#7dd3fc] shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        SFX {idx + 1}: {clip.asset.fileName}
                      </span>
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-[#8b949e]">
                      {formatDurationSeconds(clip.asset.durationSeconds)} · {formatBytes(clip.asset.sizeBytes)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveSfxClip(clip.id)}
                    disabled={disabled}
                    aria-label={`Hapus SFX ${clip.asset.fileName}`}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-[#2a1517] border border-[#7f2d32] text-xs font-semibold text-[#fecaca] hover:bg-[#381c1f] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Hapus</span>
                  </button>
                </div>

                <audio
                  ref={(el) => registerSfxAudioRef(clip.id, el)}
                  src={clip.asset.url}
                  controls
                  preload="metadata"
                  aria-label={`Pemutar cek SFX ${clip.asset.fileName}`}
                  className="w-full h-9"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#9aa3ad]">
                      Mulai pada (dtk, maks {videoDurationSeconds.toFixed(1)})
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, Number(videoDurationSeconds.toFixed(1)))}
                      step={0.1}
                      value={clip.startSeconds}
                      disabled={disabled}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        onUpdateSfxClip(clip.id, {
                          startSeconds: Number.isFinite(raw) ? raw : 0,
                        });
                      }}
                      className="w-full min-h-[40px] rounded-lg bg-[#16191f] border border-[#2c323b] px-3 py-1.5 text-xs font-mono tabular-nums text-[#f3f4f6] focus:outline-none focus:border-[#7dd3fc] disabled:opacity-45"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex items-center justify-between text-[11px] text-[#9aa3ad]">
                      <span>Volume SFX</span>
                      <span className="font-mono tabular-nums text-[#bae6fd]">
                        {Math.round(clip.volume * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(clip.volume * 100)}
                      disabled={disabled}
                      onChange={(e) =>
                        onUpdateSfxClip(clip.id, {
                          volume: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full h-10 accent-[#7dd3fc] cursor-pointer disabled:opacity-45"
                    />
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 3. Sinkron Otomatis (Whisper WASM + Deteksi Beat Web Audio) */}
      {onAutoSyncComplete && onAutoSyncUpdate && onReplayWithSong && (
        <SongSyncPanel
          disabled={disabled}
          activeTargetLabel={activeTargetLabel}
          onAutoSyncComplete={onAutoSyncComplete}
          onAutoSyncUpdate={onAutoSyncUpdate}
          onReplayWithSong={onReplayWithSong}
        />
      )}
    </section>
  );
}


