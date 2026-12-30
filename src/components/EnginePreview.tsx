import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { formatTimecode, getShotDisplayLabel } from '../utils/engineHelpers';
import {
  PREVIEW_FPS_OPTIONS,
  PREVIEW_QUALITY_OPTIONS,
  computeEffectivePreviewFps,
  type PreviewFpsCap,
  type PreviewQuality,
} from '../utils/renderMath';
import type { Shot, StoryTimeline } from '../types/story';

export interface PreviewQualityControlsProps {
  previewSize: [number, number];
  previewQuality: PreviewQuality;
  previewFpsCap: PreviewFpsCap;
  nativeFps: number;
  disabled: boolean;
  mobileFit?: boolean;
  surface?: boolean;
  onSelectPreviewQuality: (quality: PreviewQuality) => void;
  onSelectPreviewFpsCap: (cap: PreviewFpsCap) => void;
}

export function PreviewQualityControls({
  previewSize,
  previewQuality,
  previewFpsCap,
  nativeFps,
  disabled,
  mobileFit = false,
  surface = false,
  onSelectPreviewQuality,
  onSelectPreviewFpsCap,
}: PreviewQualityControlsProps) {
  const effectiveFps = computeEffectivePreviewFps(nativeFps, previewFpsCap);
  const smallBtnMinH = mobileFit ? 'min-h-[44px]' : 'min-h-[36px]';

  return (
    <div
      data-testid="preview-quality-controls"
      className={
        surface
          ? 'rounded-xl bg-[#181b20] border border-[#262b31] p-4 space-y-3'
          : 'space-y-2 pt-0.5'
      }
    >
      {surface && (
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#262b31]">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[#d1d5db]">
            Kualitas Pratinjau
          </h2>
          <span
            data-testid="preview-resolution-label"
            className="font-mono tabular-nums text-[11px] text-[#ffd23f]"
          >
            {previewSize[0]}×{previewSize[1]}
          </span>
        </div>
      )}

      <div className="space-y-1.5">
        {!surface && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#9aa3ad]">
            <span>Kualitas pratinjau</span>
            <span
              data-testid="preview-resolution-label"
              className="font-mono tabular-nums text-[#d1d5db]"
            >
              {previewSize[0]}×{previewSize[1]}
            </span>
          </div>
        )}
        <div
          role="group"
          aria-label="Pilih kualitas pratinjau"
          className="grid grid-cols-5 gap-1"
        >
          {PREVIEW_QUALITY_OPTIONS.map((opt) => {
            const isSelected = previewQuality === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`quality-${opt.id}`}
                onClick={() => onSelectPreviewQuality(opt.id)}
                disabled={disabled}
                aria-pressed={isSelected}
                title={opt.label}
                className={`${smallBtnMinH} px-1 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[#2a2414] border-[#ffd23f] text-[#ffd23f]'
                    : 'bg-[#1c2026] border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33]'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#9aa3ad]">
          <span>FPS pratinjau (hemat CPU)</span>
          <span
            data-testid="preview-fps-label"
            className="font-mono tabular-nums text-[#d1d5db]"
          >
            {effectiveFps} FPS
          </span>
        </div>
        <div
          role="group"
          aria-label="Pilih FPS pratinjau"
          className="grid grid-cols-3 gap-1.5"
        >
          {PREVIEW_FPS_OPTIONS.map((opt) => {
            const isSelected = previewFpsCap === opt.id;
            return (
              <button
                key={String(opt.id)}
                type="button"
                data-testid={`fps-cap-${String(opt.id)}`}
                onClick={() => onSelectPreviewFpsCap(opt.id)}
                disabled={disabled}
                aria-pressed={isSelected}
                title={opt.label}
                className={`${mobileFit ? 'min-h-[44px]' : 'min-h-[34px]'} px-2 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[#2a2414] border-[#ffd23f] text-[#ffd23f]'
                    : 'bg-[#1c2026] border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33]'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface SceneJumpControlsProps {
  shots: Shot[];
  sceneJumpItems?: Array<{ label: string; durationSeconds?: number }>;
  activeShotIndex: number;
  disabled: boolean;
  mobileFit?: boolean;
  surface?: boolean;
  onSelectShot: (shotIndex: number) => void;
}

export function SceneJumpControls({
  shots,
  sceneJumpItems,
  activeShotIndex,
  disabled,
  mobileFit = false,
  surface = false,
  onSelectShot,
}: SceneJumpControlsProps) {
  const count = sceneJumpItems ? sceneJumpItems.length : shots.length;

  return (
    <div
      data-testid="scene-jump-controls"
      className={
        surface
          ? 'rounded-xl bg-[#181b20] border border-[#262b31] p-4 space-y-3'
          : 'pt-0.5'
      }
    >
      {surface && (
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#262b31]">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[#d1d5db]">
            Daftar Adegan
          </h2>
          <span className="font-mono tabular-nums text-[11px] text-[#ffd23f]">
            {activeShotIndex + 1}/{Math.max(1, count)}
          </span>
        </div>
      )}
      <div
        role="group"
        aria-label="Loncat ke adegan"
        className={`flex flex-wrap items-center gap-1.5 ${
          mobileFit || surface ? '' : 'max-h-[76px] overflow-y-auto'
        }`}
      >
        {sceneJumpItems
          ? sceneJumpItems.map((scene, idx) => {
              const isActive = idx === activeShotIndex;
              const durLabel =
                typeof scene.durationSeconds === 'number'
                  ? ` (${scene.durationSeconds.toFixed(1)} dtk)`
                  : '';
              return (
                <button
                  key={`jump-pkg-${idx}`}
                  type="button"
                  onClick={() => onSelectShot(idx)}
                  disabled={disabled}
                  aria-pressed={isActive}
                  title={`Adegan ${idx + 1} — ${scene.label}${durLabel}`}
                  className={`${mobileFit ? 'min-h-[44px] px-3' : 'min-h-[32px] px-2.5'} py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                    isActive
                      ? 'bg-[#2a2414] border-[#ffd23f] text-[#ffd23f]'
                      : 'bg-[#1c2026] border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33]'
                  }`}
                >
                  Adegan {idx + 1}
                </button>
              );
            })
          : shots.map((shot, idx) => {
              const isActive = idx === activeShotIndex;
              return (
                <button
                  key={`jump-${shot.tipe ?? shot.angle ?? 'shot'}-${idx}`}
                  type="button"
                  onClick={() => onSelectShot(idx)}
                  disabled={disabled}
                  aria-pressed={isActive}
                  title={`Adegan ${idx + 1} — ${getShotDisplayLabel(shot)} (${Number(shot.durasi).toFixed(1)} dtk)`}
                  className={`${mobileFit ? 'min-h-[44px] px-3' : 'min-h-[32px] px-2.5'} py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                    isActive
                      ? 'bg-[#2a2414] border-[#ffd23f] text-[#ffd23f]'
                      : 'bg-[#1c2026] border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33]'
                  }`}
                >
                  Adegan {idx + 1}
                </button>
              );
            })}
      </div>
    </div>
  );
}

interface EnginePreviewProps {
  status: 'idle' | 'loading' | 'ready' | 'error';
  errorMessage: string | null;
  currentFrame: number;
  shots: Shot[];
  timeline: StoryTimeline;
  previewSize: [number, number];
  previewQuality: PreviewQuality;
  previewFpsCap: PreviewFpsCap;
  isRendering: boolean;
  activeShot: Shot;
  activeShotIndex: number;
  isPlaying: boolean;
  hasStory?: boolean;
  isSkillActive?: boolean;
  skillName?: string | null;
  skillCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  sceneJumpItems?: Array<{ label: string; durationSeconds?: number }>;
  mobileFit?: boolean;
  hideQualityControls?: boolean;
  hideSceneJumpControls?: boolean;
  onTogglePlay: () => void;
  onStepFrame: (delta: number) => void;
  onScrubFrame: (frame: number) => void;
  onSelectShot: (shotIndex: number) => void;
  onSelectPreviewQuality: (quality: PreviewQuality) => void;
  onSelectPreviewFpsCap: (cap: PreviewFpsCap) => void;
  onRetry: () => void;
}

export function EnginePreview({
  status,
  errorMessage,
  currentFrame,
  shots,
  timeline,
  previewSize,
  previewQuality,
  previewFpsCap,
  isRendering,
  activeShot,
  activeShotIndex,
  isPlaying,
  hasStory = true,
  isSkillActive = false,
  skillName = null,
  skillCanvasRef,
  sceneJumpItems,
  mobileFit = false,
  hideQualityControls = false,
  hideSceneJumpControls = false,
  onTogglePlay,
  onStepFrame,
  onScrubFrame,
  onSelectShot,
  onSelectPreviewQuality,
  onSelectPreviewFpsCap,
  onRetry,
}: EnginePreviewProps) {
  const isReady = status === 'ready';
  const controlsDisabled = !isReady || isRendering || !hasStory;
  const maxFrame = hasStory ? Math.max(0, timeline.totalFrames - 1) : 0;
  // Desktop stage scales to fill available viewport height without scrolling or clipping.
  const stageSizeCls = mobileFit
    ? 'w-[min(210px,56vw)] aspect-[9/16]'
    : 'h-[clamp(280px,calc(100dvh-204px),660px)] w-auto max-w-full aspect-[9/16]';
  const ctrlWidthCls = mobileFit ? 'w-full max-w-[340px]' : 'w-full max-w-[372px]';

  return (
    <section
      id="pratinjau"
      aria-label="Pratinjau animasi 9:16"
      className={`scroll-mt-20 flex flex-col items-center ${
        mobileFit ? 'gap-2' : 'gap-2.5'
      }`}
    >
      {/* Preview Stage (fits 9:16 completely inside viewport and contains custom ukuran via object-contain) */}
      <div
        data-testid="preview-stage"
        className={`relative ${stageSizeCls} rounded-xl overflow-hidden bg-[#0b0d0f] border border-[#2a2f36] shadow-2xl shadow-black/50`}
      >
        {/* Persistent canvas required verbatim by built-in engine.js ("out") */}
        <canvas
          id="out"
          data-testid="engine-canvas"
          data-status={status}
          data-frame={currentFrame}
          data-shot={activeShotIndex}
          data-width={timeline.width}
          data-height={timeline.height}
          data-preview-width={previewSize[0]}
          data-preview-height={previewSize[1]}
          className={`block w-full h-full object-contain transition-opacity duration-200 ${
            !isSkillActive && status === 'ready' && hasStory
              ? 'opacity-100'
              : 'opacity-0 pointer-events-none absolute inset-0'
          }`}
        />

        {/* Sibling 2D canvas exclusively for sandboxed custom skill ImageBitmap frames */}
        <canvas
          id="skill-out"
          ref={skillCanvasRef}
          data-testid="skill-canvas"
          width={timeline.width}
          height={timeline.height}
          className={`block w-full h-full object-contain transition-opacity duration-200 ${
            isSkillActive && status === 'ready' && hasStory
              ? 'opacity-100'
              : 'opacity-0 pointer-events-none absolute inset-0'
          }`}
        />

        {/* Empty canvas overlay when no story is loaded */}
        {status === 'ready' && !hasStory && (
          <div
            data-testid="empty-canvas-overlay"
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center bg-[#0b0d0f]"
          >
            <div className="w-10 h-10 rounded-full border border-[#2c323b] bg-[#14171c] flex items-center justify-center text-[#5c6470]">
              <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-[#d1d5db]">Kanvas kosong</p>
            <p className="text-xs text-[#7c8591] leading-relaxed max-w-[220px]">
              Buat cerita dengan AI atau tempel JSON di tab Naskah &amp; JSON.
            </p>
          </div>
        )}

        {/* Loading overlay */}
        {(status === 'idle' || status === 'loading') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center bg-[#0e1013]">
            <Loader2 className="w-7 h-7 text-[#ffd23f] animate-spin" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#f3f4f6]">Menyiapkan mesin animasi</p>
              <p className="text-xs text-[#9aa3ad] leading-relaxed">
                Memuat font Montserrat 800 dan menginisialisasi kanvas WebGL2.
              </p>
            </div>
          </div>
        )}

        {/* Unsupported / Error overlay */}
        {status === 'error' && (
          <div
            role="alert"
            className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center bg-[#141112]"
          >
            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[#3b1b1d] text-[#f87171]">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-[#f3f4f6]">
                Mesin tidak dapat dijalankan
              </h2>
              <p className="text-xs text-[#d1d5db] leading-relaxed">
                {errorMessage || 'Terjadi kendala saat menyiapkan WebGL2 di browser ini.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#ffd23f] text-[#1c1408] text-sm font-semibold hover:bg-[#ffdc66] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Coba Lagi
            </button>
          </div>
        )}
      </div>

      {/* Timeline slider, transport buttons, optional quality controls (HP), and scene jump buttons */}
      <div className={`${ctrlWidthCls} flex flex-col gap-1.5`}>
        <div className="flex items-center justify-between gap-2 text-xs text-[#9aa3ad]">
          <span className="truncate">
            {hasStory ? (
              <>
                Adegan {activeShotIndex + 1} ·{' '}
                {sceneJumpItems?.[activeShotIndex]?.label
                  ? sceneJumpItems[activeShotIndex].label
                  : isSkillActive
                    ? skillName || 'Skill Kustom'
                    : getShotDisplayLabel(activeShot)}
              </>
            ) : (
              'Belum ada adegan'
            )}
          </span>
          <span className="font-mono tabular-nums text-[#e5e7eb] shrink-0">
            {hasStory
              ? `${formatTimecode(currentFrame, timeline.fps)} · ${currentFrame + 1}/${timeline.totalFrames}`
              : '00:00.00 · 0/0'}
          </span>
        </div>

        {/* Time slider */}
        <div className="flex items-center gap-2">
          <label htmlFor="frame-slider" className="sr-only">
            Slider waktu pratinjau
          </label>
          <input
            id="frame-slider"
            data-testid="frame-slider"
            type="range"
            min={0}
            max={maxFrame}
            step={1}
            value={Math.min(currentFrame, maxFrame)}
            disabled={controlsDisabled || maxFrame <= 0}
            onChange={(e) => onScrubFrame(Number(e.target.value))}
            className="w-full h-7 accent-[#ffd23f] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          />
        </div>

        {/* Transport buttons */}
        <div className="grid grid-cols-[44px_1fr_44px] items-center gap-2">
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            disabled={controlsDisabled || currentFrame <= 0}
            aria-label="Frame sebelumnya"
            className="min-h-[42px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#1c2026] border border-[#2c323b] text-[#e5e7eb] hover:bg-[#252a32] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={controlsDisabled}
            aria-pressed={isPlaying}
            className={`min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
              isPlaying
                ? 'bg-[#2a2f36] text-[#f3f4f6] border border-[#3c434d] hover:bg-[#333942]'
                : 'bg-[#ffd23f] text-[#1c1408] hover:bg-[#ffdc66]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" aria-hidden="true" />
                Jeda Pratinjau
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                Putar Pratinjau
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(1)}
            disabled={controlsDisabled || currentFrame >= maxFrame}
            aria-label="Frame berikutnya"
            className="min-h-[42px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#1c2026] border border-[#2c323b] text-[#e5e7eb] hover:bg-[#252a32] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Keep quality controls inline on Mode HP; Mode Desktop renders them in the leftmost sidebar */}
        {!hideQualityControls && (
          <PreviewQualityControls
            previewSize={previewSize}
            previewQuality={previewQuality}
            previewFpsCap={previewFpsCap}
            nativeFps={timeline.fps}
            disabled={controlsDisabled}
            mobileFit={mobileFit}
            onSelectPreviewQuality={onSelectPreviewQuality}
            onSelectPreviewFpsCap={onSelectPreviewFpsCap}
          />
        )}

        {/* Keep scene jump buttons inline on Mode HP; Mode Desktop renders them in the leftmost sidebar */}
        {!hideSceneJumpControls && (
          <SceneJumpControls
            shots={shots}
            sceneJumpItems={sceneJumpItems}
            activeShotIndex={activeShotIndex}
            disabled={controlsDisabled}
            mobileFit={mobileFit}
            onSelectShot={onSelectShot}
          />
        )}
      </div>
    </section>
  );
}

