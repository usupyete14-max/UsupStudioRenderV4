import { AlertTriangle, CheckCircle2, Download, Film, Square } from 'lucide-react';
import { formatBytes, formatRemainingTime, type RenderProgress } from '../utils/renderMath';
import type { RenderMp4Result } from '../utils/mp4Renderer';
import type { StoryTimeline } from '../types/story';

export type RenderState = 'idle' | 'rendering' | 'done' | 'cancelled' | 'error';

interface RenderPanelProps {
  timeline: StoryTimeline;
  engineReady: boolean;
  previewSize: [number, number];
  isReducedPreview: boolean;
  hasAudio: boolean;
  h264Supported: boolean;
  h264Reason: string | null;
  audioEncoderSupported?: boolean;
  audioEncoderReason?: string | null;
  webmSupported?: boolean;
  renderState: RenderState;
  progress: RenderProgress | null;
  wakeLockActive: boolean;
  errorMessage: string | null;
  result: (RenderMp4Result & { format?: 'mp4' | 'webm' }) | null;
  onStartRender: () => void;
  onStartWebmRender?: () => void;
  onCancelRender: () => void;
}

export function RenderPanel({
  timeline,
  engineReady,
  previewSize,
  isReducedPreview,
  hasAudio,
  h264Supported,
  h264Reason,
  audioEncoderSupported = true,
  audioEncoderReason = null,
  webmSupported = false,
  renderState,
  progress,
  wakeLockActive,
  errorMessage,
  result,
  onStartRender,
  onStartWebmRender,
  onCancelRender,
}: RenderPanelProps) {
  const isRendering = renderState === 'rendering';
  const canStart = engineReady && h264Supported && !isRendering;
  const canStartWebm = Boolean(engineReady && webmSupported && onStartWebmRender && !isRendering);
  const resultExtLabel = result?.format === 'webm' ? 'WebM' : 'MP4';

  return (
    <section
      id="render"
      aria-label="Render video MP4"
      className="scroll-mt-20 rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#f3f4f6]">Render ke MP4 (H.264)</h2>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            Memproses semua frame berurutan sesuai JSON ({timeline.width}×{timeline.height} ·{' '}
            {timeline.fps} FPS · {timeline.totalFrames} frame ·{' '}
            {hasAudio ? 'dengan suara AAC' : 'tanpa audio'}) langsung di browser.
            {isReducedPreview &&
              ` Mode pratinjau ${previewSize[0]}×${previewSize[1]} tidak memengaruhi resolusi MP4.`}
          </p>
        </div>
      </div>

      {/* Unsupported WebCodecs / H.264 notice */}
      {!h264Supported && (
        <div
          role="alert"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-4 py-3 flex items-start gap-2.5 text-[#fecaca]"
        >
          <AlertTriangle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed">
            {h264Reason || 'Browser ini belum mendukung encode MP4 H.264 lewat WebCodecs.'}
          </p>
        </div>
      )}

      {/* AudioEncoder (AAC) notice when audio is attached but AAC unsupported */}
      {h264Supported && hasAudio && !audioEncoderSupported && audioEncoderReason && (
        <div
          role="status"
          className="rounded-lg bg-[#251f11] border border-[#6b531b] px-4 py-2.5 flex items-start gap-2.5 text-[#fde68a]"
        >
          <AlertTriangle className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed">{audioEncoderReason}</p>
        </div>
      )}

      {/* Primary action or progress */}
      {!isRendering ? (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartRender}
            disabled={!canStart}
            className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#ffd23f] text-[#1c1408] text-sm font-semibold hover:bg-[#ffdc66] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Film className="w-4 h-4" aria-hidden="true" />
            {result && result.format !== 'webm' ? 'Render Ulang MP4' : 'Render MP4'}
          </button>

          {!h264Supported && onStartWebmRender && (
            <button
              type="button"
              data-testid="btn-render-webm"
              onClick={onStartWebmRender}
              disabled={!canStartWebm}
              className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#162933] border border-[#2d586b] text-sm font-semibold text-[#bae6fd] hover:bg-[#1c3442] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Film className="w-4 h-4" aria-hidden="true" />
              Ekspor WebM
            </button>
          )}
        </div>
      ) : (
        <div
          data-testid="render-progress"
          className="rounded-lg bg-[#121519] border border-[#2c323b] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-[#f3f4f6]">Sedang merender MP4...</span>
            <span className="font-mono tabular-nums text-[#ffd23f]">
              {progress?.percent ?? 0}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={progress?.percent ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progres render MP4"
            className="w-full h-2.5 rounded-full bg-[#232830] overflow-hidden"
          >
            <div
              className="h-full bg-[#ffd23f] transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${Math.max(0, Math.min(100, progress?.percent ?? 0)) / 100})` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[#9aa3ad]">
            <span className="font-mono tabular-nums text-[#e5e7eb]">
              Frame {progress?.frame ?? 0} / {progress?.totalFrames ?? timeline.totalFrames}
            </span>
            <span className="font-mono tabular-nums">
              Sisa waktu: {formatRemainingTime(progress?.etaSeconds ?? null)}
            </span>
          </div>

          {wakeLockActive && (
            <p className="text-[11px] text-[#9aa3ad]">
              Layar dijaga tetap menyala selama proses render berlangsung.
            </p>
          )}

          <button
            type="button"
            onClick={onCancelRender}
            className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2a1517] border border-[#7f2d32] text-sm font-semibold text-[#fecaca] hover:bg-[#381c1f] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            Batal
          </button>
        </div>
      )}

      {/* Cancelled notice */}
      {renderState === 'cancelled' && (
        <div
          role="status"
          className="rounded-lg bg-[#251f11] border border-[#6b531b] px-4 py-2.5 text-xs text-[#fde68a]"
        >
          Render dibatalkan. Anda dapat memulai ulang kapan saja.
        </div>
      )}

      {/* Error notice */}
      {renderState === 'error' && errorMessage && (
        <div
          role="alert"
          data-testid="render-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-4 py-3 flex items-start gap-2.5 text-[#fecaca]"
        >
          <AlertTriangle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed">{errorMessage}</p>
        </div>
      )}

      {/* Completed video player + download */}
      {renderState === 'done' && result && (
        <div
          data-testid="render-result"
          className="rounded-lg bg-[#121519] border border-[#2c323b] p-4 space-y-4"
        >
          <div className="flex items-start gap-2.5 text-xs text-[#bbf7d0]">
            <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold text-[#d1fae5]">Video {resultExtLabel} siap diunduh</p>
              <p className="font-mono tabular-nums text-[#9aa3ad]">
                {result.width}×{result.height} · {result.fps} FPS · {result.totalFrames} frame ·{' '}
                {result.durationSeconds.toFixed(1)} dtk ·{' '}
                {result.hasAudio
                  ? result.usedAacFallback
                    ? 'Audio AAC (cadangan)'
                    : 'Audio AAC'
                  : 'Tanpa audio'}{' '}
                · {formatBytes(result.sizeBytes)}
              </p>
            </div>
          </div>

          <div className="w-full max-w-[210px] mx-auto sm:mx-0 rounded-lg overflow-hidden bg-black border border-[#2a2f36]">
            <video
              src={result.url}
              controls
              playsInline
              preload="auto"
              aria-label={`Pemutar video hasil render ${resultExtLabel}`}
              className="block w-full max-h-[370px] object-contain"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
            <a
              href={result.url}
              download={result.fileName}
              data-testid="download-mp4"
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#ffd23f] text-[#1c1408] text-sm font-semibold hover:bg-[#ffdc66] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Unduh {resultExtLabel}
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
