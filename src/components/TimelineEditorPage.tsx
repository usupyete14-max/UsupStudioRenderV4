import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Copy,
  Film,
  Loader2,
  Magnet,
  Maximize2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildSnapTargets,
  clampClipStart,
  computeClipBarGeometry,
  computeFitPxPerSecond,
  computeRulerTicks,
  computeWaveformPeaks,
  formatTimelineTimecode,
  pixelsToSeconds,
  secondsToPixels,
  snapSecondsToTargets,
} from '../utils/timelineMath';
import { formatDurationSeconds } from '../utils/audioHelpers';
import {
  mixBufferToMono,
  type NarratorAudioAsset,
  type SfxAudioClip,
} from '../utils/audioProcessor';
import type { StoryTimeline } from '../types/story';

type SelectedTrackRef =
  | { kind: 'narrator' }
  | { kind: 'sfx'; id: string }
  | null;

interface DragSession {
  kind: 'narrator' | 'sfx';
  clipId?: string;
  startClientX: number;
  initialOffsetSec: number;
  currentSec: number;
  element: HTMLDivElement;
  timeLabelEl: HTMLSpanElement | null;
  snapTargets: number[];
  moved: boolean;
}

interface TimelineEditorPageProps {
  projectTitle: string;
  timeline: StoryTimeline;
  sceneLabels: string[];
  initialFrame: number;
  engineStatus: 'idle' | 'loading' | 'ready' | 'error';
  errorMessage: string | null;
  isSkillActive: boolean;
  engineLabel: string;
  previewSize: [number, number];
  isPlaying: boolean;
  isRendering: boolean;
  audioAsset: NarratorAudioAsset | null;
  effectiveAudioBuffer: AudioBuffer | null;
  effectiveAudioDuration: number;
  isArranged: boolean;
  narratorOffsetSeconds: number;
  narratorVolume: number;
  narratorMuted: boolean;
  isDecodingAudio: boolean;
  audioError: string | null;
  sfxClips: SfxAudioClip[];
  isDecodingSfx: boolean;
  sfxError: string | null;
  subscribeFrame: (listener: (frame: number) => void) => () => void;
  copyActiveCanvasTo: (target: HTMLCanvasElement | null) => void;
  onCommitFrame: () => void;
  onRetryEngine: () => void;
  onBackToStudio: () => void;
  onOpenRender: () => void;
  onTogglePlay: () => void;
  onScrubFrame: (frame: number, silentReact?: boolean) => void;
  onUploadNarrator: (file: File) => void;
  onRemoveNarrator: () => void;
  onUpdateNarratorMix: (patch: {
    offsetSeconds?: number;
    volume?: number;
    muted?: boolean;
  }) => void;
  onUploadSfx: (file: File) => void;
  onUpdateSfxClip: (
    id: string,
    patch: Partial<Pick<SfxAudioClip, 'startSeconds' | 'volume' | 'muted'>>,
  ) => void;
  onDuplicateSfxClip: (id: string) => void;
  onRemoveSfxClip: (id: string) => void;
}

const MIN_PX_PER_SEC = 20;
const MAX_PX_PER_SEC = 240;

const WaveformCanvas = memo(function WaveformCanvas({
  peaks,
  color,
  widthPx,
  heightPx = 54,
}: {
  peaks: number[];
  color: string;
  widthPx: number;
  heightPx?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const safeWidth = Math.max(24, Math.round(widthPx));
    const safeHeight = Math.max(24, Math.round(heightPx));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(safeWidth * dpr);
    const targetH = Math.round(safeHeight * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, safeWidth, safeHeight);

    const count = peaks.length;
    if (count === 0) return;

    ctx.fillStyle = color;
    ctx.globalAlpha = 0.86;

    const mid = safeHeight / 2;
    const maxBarHeight = Math.max(4, safeHeight - 10);
    const step = safeWidth / count;
    const barW = Math.max(1.2, Math.min(2.6, step * 0.58));

    for (let i = 0; i < count; i++) {
      const peak = peaks[i];
      const barH = Math.max(2, peak * maxBarHeight);
      const x = i * step + (step - barW) * 0.5;
      const y = mid - barH * 0.5;
      ctx.fillRect(x, y, barW, barH);
    }
  }, [color, heightPx, peaks, widthPx]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none block"
    />
  );
});

export function TimelineEditorPage({
  projectTitle,
  timeline,
  sceneLabels,
  initialFrame,
  engineStatus,
  errorMessage,
  isSkillActive,
  engineLabel,
  previewSize,
  isPlaying,
  isRendering,
  audioAsset,
  effectiveAudioBuffer,
  effectiveAudioDuration,
  isArranged,
  narratorOffsetSeconds,
  narratorVolume,
  narratorMuted,
  isDecodingAudio,
  audioError,
  sfxClips,
  isDecodingSfx,
  sfxError,
  subscribeFrame,
  copyActiveCanvasTo,
  onCommitFrame,
  onRetryEngine,
  onBackToStudio,
  onOpenRender,
  onTogglePlay,
  onScrubFrame,
  onUploadNarrator,
  onRemoveNarrator,
  onUpdateNarratorMix,
  onUploadSfx,
  onUpdateSfxClip,
  onDuplicateSfxClip,
  onRemoveSfxClip,
}: TimelineEditorPageProps) {
  const narratorInputRef = useRef<HTMLInputElement | null>(null);
  const sfxInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playheadElRef = useRef<HTMLDivElement | null>(null);
  const timecodeElRef = useRef<HTMLSpanElement | null>(null);
  const activeSceneLabelElRef = useRef<HTMLSpanElement | null>(null);
  const previewSceneLabelElRef = useRef<HTMLSpanElement | null>(null);
  const rulerElRef = useRef<HTMLDivElement | null>(null);
  const snapGuideElRef = useRef<HTMLDivElement | null>(null);
  const narratorTimeLabelRef = useRef<HTMLSpanElement | null>(null);
  const sfxTimeLabelRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const sceneBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dragRef = useRef<DragSession | null>(null);
  const isScrubbingRulerRef = useRef(false);

  const totalSeconds = Math.max(1, timeline.totalSeconds);
  const initialClampedFrame = Math.max(
    0,
    Math.min(Math.max(0, timeline.totalFrames - 1), initialFrame),
  );
  const currentFrameRef = useRef<number>(initialClampedFrame);
  const activeSceneIndexRef = useRef<number>(0);

  const [pxPerSecond, setPxPerSecond] = useState<number>(80);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [selected, setSelected] = useState<SelectedTrackRef>(null);
  const hasManualZoomRef = useRef<boolean>(false);

  const pxPerSecondRef = useRef<number>(pxPerSecond);
  pxPerSecondRef.current = pxPerSecond;

  const snapEnabledRef = useRef<boolean>(snapEnabled);
  snapEnabledRef.current = snapEnabled;

  const timelineStartsRef = useRef<number[]>(timeline.starts);
  timelineStartsRef.current = timeline.starts;

  const sceneLabelsRef = useRef<string[]>(sceneLabels);
  sceneLabelsRef.current = sceneLabels;

  const timelineWidthPx = useMemo(() => {
    const raw = Math.ceil(secondsToPixels(totalSeconds, pxPerSecond));
    return Math.max(320, raw + (hasManualZoomRef.current ? 48 : 8));
  }, [pxPerSecond, totalSeconds]);

  const findSceneIndexAtSeconds = useCallback((seconds: number) => {
    const starts = timelineStartsRef.current;
    let idx = 0;
    for (let i = 0; i < starts.length; i++) {
      if (seconds + 1e-4 >= starts[i]) {
        idx = i;
      }
    }
    return idx;
  }, []);

  const applySceneHighlight = useCallback((nextIdx: number) => {
    const prevIdx = activeSceneIndexRef.current;
    if (prevIdx !== nextIdx) {
      const prevBtn = sceneBtnRefs.current[prevIdx];
      if (prevBtn) {
        prevBtn.classList.remove('bg-[#252a33]', 'border-[#ffd23f]', 'text-[#f3f4f6]');
        prevBtn.classList.add('bg-[#191d24]', 'border-[#2c323b]', 'text-[#d1d5db]');
      }
      const nextBtn = sceneBtnRefs.current[nextIdx];
      if (nextBtn) {
        nextBtn.classList.remove('bg-[#191d24]', 'border-[#2c323b]', 'text-[#d1d5db]');
        nextBtn.classList.add('bg-[#252a33]', 'border-[#ffd23f]', 'text-[#f3f4f6]');
      }
      activeSceneIndexRef.current = nextIdx;
    }

    const label = sceneLabelsRef.current[nextIdx] || `Adegan ${nextIdx + 1}`;
    if (activeSceneLabelElRef.current) {
      activeSceneLabelElRef.current.textContent = label;
    }
    if (previewSceneLabelElRef.current) {
      previewSceneLabelElRef.current.textContent = `${nextIdx + 1}/${Math.max(1, timelineStartsRef.current.length)}`;
    }
  }, []);

  // Imperative 60fps UI sync: playhead transform, timecode text, scene highlight & 2D preview mirror.
  const syncFrameVisuals = useCallback(
    (frame: number, mirrorVideo = true) => {
      const clampedFrame = Math.max(
        0,
        Math.min(Math.max(0, timeline.totalFrames - 1), frame),
      );
      currentFrameRef.current = clampedFrame;
      const sec = Math.max(0, Math.min(totalSeconds, clampedFrame / Math.max(1, timeline.fps)));
      const leftPx = secondsToPixels(sec, pxPerSecondRef.current);

      if (playheadElRef.current) {
        playheadElRef.current.style.transform = `translate3d(${leftPx}px, 0, 0)`;
      }
      if (timecodeElRef.current) {
        timecodeElRef.current.textContent = formatTimelineTimecode(sec);
      }
      if (rulerElRef.current) {
        rulerElRef.current.setAttribute('aria-valuenow', String(Number(sec.toFixed(2))));
      }
      applySceneHighlight(findSceneIndexAtSeconds(sec));

      if (mirrorVideo) {
        copyActiveCanvasTo(previewCanvasRef.current);
      }
    },
    [applySceneHighlight, copyActiveCanvasTo, findSceneIndexAtSeconds, timeline.fps, timeline.totalFrames, totalSeconds],
  );

  // Keep imperative playhead/readouts synced to external frame updates without React re-renders.
  useEffect(() => {
    syncFrameVisuals(currentFrameRef.current, engineStatus === 'ready');
    const unsubscribe = subscribeFrame((frame) => {
      syncFrameVisuals(frame, true);
    });
    return unsubscribe;
  }, [engineStatus, isSkillActive, previewSize, pxPerSecond, subscribeFrame, syncFrameVisuals]);

  // Sync mirror canvas whenever the Timeline initially opens or zoom/story changes.
  useEffect(() => {
    if (engineStatus === 'ready') {
      copyActiveCanvasTo(previewCanvasRef.current);
    }
  }, [copyActiveCanvasTo, engineStatus, isSkillActive, previewSize, timeline]);

  // Auto-fit timeline to exact visible lane width on mount & container resize (until user zooms manually).
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const fitToContainer = () => {
      if (hasManualZoomRef.current) return;
      const availableWidth = Math.max(260, el.clientWidth - 12);
      setPxPerSecond(computeFitPxPerSecond(totalSeconds, availableWidth));
    };
    fitToContainer();
    const ro = new ResizeObserver(fitToContainer);
    ro.observe(el);
    return () => ro.disconnect();
  }, [totalSeconds]);

  // Spacebar toggles play/pause while editing timeline (ignored when typing in inputs).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== ' ') return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') {
        return;
      }
      event.preventDefault();
      if (!isRendering) {
        onTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRendering, onTogglePlay]);

  // Clear selection if deleted.
  useEffect(() => {
    if (selected?.kind === 'narrator' && !audioAsset) {
      setSelected(null);
    } else if (
      selected?.kind === 'sfx' &&
      !sfxClips.some((clip) => clip.id === selected.id)
    ) {
      setSelected(null);
    }
  }, [audioAsset, selected, sfxClips]);

  // Real mono waveform peaks computed once per loaded buffer.
  const narratorPeaks = useMemo(() => {
    if (!effectiveAudioBuffer) return [];
    const mono = mixBufferToMono(effectiveAudioBuffer);
    const barCount = Math.max(36, Math.min(260, Math.round(effectiveAudioDuration * 12)));
    return computeWaveformPeaks(mono, barCount);
  }, [effectiveAudioBuffer, effectiveAudioDuration]);

  const sfxPeaksById = useMemo(() => {
    const map: Record<string, number[]> = {};
    for (const clip of sfxClips) {
      const mono = mixBufferToMono(clip.asset.buffer);
      const barCount = Math.max(18, Math.min(180, Math.round(clip.asset.durationSeconds * 16)));
      map[clip.id] = computeWaveformPeaks(mono, barCount);
    }
    return map;
  }, [sfxClips]);

  const rulerTicks = useMemo(
    () => computeRulerTicks(totalSeconds, pxPerSecond),
    [totalSeconds, pxPerSecond],
  );

  // Base snap targets intentionally exclude live playhead so playback never invalidates this memo.
  const baseSnapTargets = useMemo(
    () => buildSnapTargets(totalSeconds, timeline.starts, null, 0.5),
    [totalSeconds, timeline.starts],
  );

  const snapThresholdSeconds = useMemo(
    () => Math.max(0.08, 10 / pxPerSecond),
    [pxPerSecond],
  );

  const sceneBlocks = useMemo(() => {
    return timeline.starts.map((start, idx) => {
      const nextStart =
        idx < timeline.starts.length - 1 ? timeline.starts[idx + 1] : totalSeconds;
      const dur = Math.max(0.1, nextStart - start);
      return {
        index: idx,
        label: sceneLabels[idx] || `Adegan ${idx + 1}`,
        startSeconds: start,
        durationSeconds: dur,
        leftPx: secondsToPixels(start, pxPerSecond),
        widthPx: Math.max(18, secondsToPixels(dur, pxPerSecond)),
      };
    });
  }, [pxPerSecond, sceneLabels, timeline.starts, totalSeconds]);

  const initialPlayheadSec = Math.max(
    0,
    Math.min(totalSeconds, currentFrameRef.current / Math.max(1, timeline.fps)),
  );
  const initialActiveSceneIdx = useMemo(() => {
    let idx = 0;
    for (let i = 0; i < timeline.starts.length; i++) {
      if (initialPlayheadSec + 1e-4 >= timeline.starts[i]) {
        idx = i;
      }
    }
    return idx;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeline.starts]);

  const handleFitZoom = () => {
    hasManualZoomRef.current = false;
    const el = scrollContainerRef.current;
    const width = el ? Math.max(260, el.clientWidth - 12) : 880;
    setPxPerSecond(computeFitPxPerSecond(totalSeconds, width));
  };

  const scrubFromClientX = (clientX: number, trackEl: HTMLElement) => {
    const rect = trackEl.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    const sec = clampClipStart(pixelsToSeconds(x, pxPerSecondRef.current), totalSeconds);
    const frame = Math.min(
      Math.max(0, timeline.totalFrames - 1),
      Math.max(0, Math.round(sec * timeline.fps)),
    );
    // Instant local playhead feedback without waiting for React state.
    syncFrameVisuals(frame, false);
    onScrubFrame(frame, true);
  };

  const handleRulerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isRendering) return;
    isScrubbingRulerRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubFromClientX(e.clientX, e.currentTarget);
  };

  const handleRulerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRulerRef.current) return;
    scrubFromClientX(e.clientX, e.currentTarget);
  };

  const handleRulerPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRulerRef.current) return;
    isScrubbingRulerRef.current = false;
    onCommitFrame();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const hideSnapGuide = () => {
    if (snapGuideElRef.current) {
      snapGuideElRef.current.style.opacity = '0';
    }
  };

  const startClipDrag = (
    e: ReactPointerEvent<HTMLDivElement>,
    kind: 'narrator' | 'sfx',
    initialOffsetSec: number,
    clipId?: string,
  ) => {
    if (isRendering) return;
    e.stopPropagation();
    const targetEl = e.currentTarget;
    setSelected(kind === 'narrator' ? { kind: 'narrator' } : { kind: 'sfx', id: clipId! });

    const playheadSec = Number(
      Math.max(
        0,
        Math.min(totalSeconds, currentFrameRef.current / Math.max(1, timeline.fps)),
      ).toFixed(2),
    );
    const snapTargets = baseSnapTargets.includes(playheadSec)
      ? baseSnapTargets
      : [...baseSnapTargets, playheadSec].sort((a, b) => a - b);

    const timeLabelEl =
      kind === 'narrator'
        ? narratorTimeLabelRef.current
        : clipId
          ? sfxTimeLabelRefs.current[clipId] ?? null
          : null;

    dragRef.current = {
      kind,
      clipId,
      startClientX: e.clientX,
      initialOffsetSec,
      currentSec: initialOffsetSec,
      element: targetEl,
      timeLabelEl,
      snapTargets,
      moved: false,
    };

    targetEl.classList.remove('cursor-grab');
    targetEl.classList.add('cursor-grabbing');
    targetEl.setPointerCapture(e.pointerId);
  };

  const moveClipDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const session = dragRef.current;
    if (!session) return;

    const scale = pxPerSecondRef.current;
    const deltaPx = e.clientX - session.startClientX;
    if (Math.abs(deltaPx) > 1) {
      session.moved = true;
    }

    const rawStart = clampClipStart(
      session.initialOffsetSec + deltaPx / scale,
      totalSeconds,
    );

    const snapped = snapEnabledRef.current
      ? snapSecondsToTargets(rawStart, session.snapTargets, snapThresholdSeconds)
      : { seconds: Number(rawStart.toFixed(2)), snappedTo: null };

    session.currentSec = snapped.seconds;

    // Move clip using GPU-composited transform — zero App/React re-renders during drag.
    const visualDeltaPx =
      secondsToPixels(snapped.seconds, scale) -
      secondsToPixels(session.initialOffsetSec, scale);
    session.element.style.transform = `translate3d(${visualDeltaPx}px, 0, 0)`;

    if (session.timeLabelEl) {
      session.timeLabelEl.textContent = `${snapped.seconds.toFixed(2)}s`;
    }

    if (snapGuideElRef.current) {
      if (snapped.snappedTo !== null) {
        const snapPx = secondsToPixels(snapped.snappedTo, scale);
        snapGuideElRef.current.style.transform = `translate3d(${snapPx}px, 0, 0)`;
        snapGuideElRef.current.style.opacity = '1';
      } else {
        snapGuideElRef.current.style.opacity = '0';
      }
    }
  };

  const endClipDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const session = dragRef.current;
    if (!session) return;
    dragRef.current = null;

    session.element.style.transform = '';
    session.element.classList.remove('cursor-grabbing');
    session.element.classList.add('cursor-grab');
    hideSnapGuide();

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    // Commit final clip start position once when drag ends.
    if (session.moved && session.currentSec !== session.initialOffsetSec) {
      if (session.kind === 'narrator') {
        onUpdateNarratorMix({ offsetSeconds: session.currentSec });
      } else if (session.clipId) {
        onUpdateSfxClip(session.clipId, { startSeconds: session.currentSec });
      }
    } else if (session.timeLabelEl) {
      session.timeLabelEl.textContent = `${session.initialOffsetSec.toFixed(2)}s`;
    }
  };

  const handleNarratorFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onUploadNarrator(file);
    event.target.value = '';
  };

  const handleSfxFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onUploadSfx(file);
    event.target.value = '';
  };

  const selectedSfxClip =
    selected?.kind === 'sfx' ? sfxClips.find((c) => c.id === selected.id) ?? null : null;

  const narratorGeo = audioAsset
    ? computeClipBarGeometry(
        narratorOffsetSeconds,
        effectiveAudioDuration,
        totalSeconds,
        pxPerSecond,
      )
    : null;

  const initialPlayheadLeftPx = secondsToPixels(initialPlayheadSec, pxPerSecond);

  return (
    <div
      data-testid="timeline-editor-page"
      className="flex-1 min-h-0 w-full max-w-none px-3 sm:px-4 py-2.5 flex flex-col gap-2.5 lg:h-[calc(100dvh-56px)] lg:overflow-hidden"
    >
      {/* Hidden upload inputs */}
      <input
        ref={narratorInputRef}
        type="file"
        accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav"
        aria-label="Pilih file audio narator di timeline"
        className="hidden"
        onChange={handleNarratorFile}
      />
      <input
        ref={sfxInputRef}
        type="file"
        accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav"
        aria-label="Pilih file audio SFX di timeline"
        className="hidden"
        onChange={handleSfxFile}
      />

      {/* Compact single-row top toolbar */}
      <section className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#23272e]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="btn-timeline-back"
            onClick={onBackToStudio}
            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#262b33] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Studio</span>
          </button>
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h1
              className="text-sm sm:text-base font-bold tracking-tight text-[#f3f4f6] truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Timeline Audio &amp; SFX
            </h1>
            <p className="hidden sm:inline text-xs text-[#8b949e] truncate">
              {projectTitle} · {timeline.starts.length} adegan ·{' '}
              {formatDurationSeconds(totalSeconds)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="timeline-upload-narrator"
            disabled={isRendering || isDecodingAudio}
            onClick={() => narratorInputRef.current?.click()}
            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg bg-[#2a2414] border border-[#6b531b] text-xs font-semibold text-[#fde68a] hover:bg-[#362e19] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isDecodingAudio ? 'Membaca...' : audioAsset ? 'Ganti Narator' : 'Narator'}
            </span>
          </button>
          <button
            type="button"
            data-testid="timeline-upload-sfx"
            disabled={isRendering || isDecodingSfx}
            onClick={() => sfxInputRef.current?.click()}
            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg bg-[#162933] border border-[#2d586b] text-xs font-semibold text-[#bae6fd] hover:bg-[#1c3442] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isDecodingSfx ? 'Membaca...' : 'Tambah SFX'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenRender}
            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg bg-[#ffd23f] text-[#1c1408] text-xs font-semibold hover:bg-[#ffdc66] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Film className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Render MP4</span>
          </button>
        </div>
      </section>

      {/* Errors if any */}
      {(audioError || sfxError) && (
        <div
          role="alert"
          className="shrink-0 rounded-lg bg-[#2a1517] border border-[#7f2d32] px-3.5 py-2 text-xs text-[#fecaca]"
        >
          {audioError || sfxError}
        </div>
      )}

      {/* Compact Top Panel: 9:16 Video Preview beside Transport & Zoom controls */}
      <section
        aria-label="Preview video dan kontrol pemutaran timeline"
        className="shrink-0 rounded-xl bg-[#181b20] border border-[#262b31] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5"
      >
        {/* Mirrored 9:16 Video Preview Stage */}
        <div
          data-testid="timeline-video-preview"
          className="relative self-center sm:self-auto shrink-0 h-[clamp(142px,24dvh,204px)] aspect-[9/16] rounded-lg overflow-hidden bg-[#0b0d0f] border border-[#2c323b]"
        >
          <canvas
            ref={previewCanvasRef}
            data-testid="timeline-preview-canvas"
            width={timeline.width}
            height={timeline.height}
            aria-label="Pratinjau video animasi di timeline"
            className={`block w-full h-full object-contain transition-opacity duration-150 ${
              engineStatus === 'ready' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {(engineStatus === 'idle' || engineStatus === 'loading') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2 text-center bg-[#0e1013]">
              <Loader2 className="w-4 h-4 text-[#ffd23f] animate-spin" aria-hidden="true" />
              <p className="text-[10px] font-medium text-[#d1d5db] leading-tight">
                Memuat...
              </p>
            </div>
          )}

          {engineStatus === 'error' && (
            <div
              role="alert"
              className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2 text-center bg-[#181112]"
            >
              <AlertTriangle className="w-4 h-4 text-[#f87171]" aria-hidden="true" />
              <p className="text-[10px] text-[#fecaca] leading-tight line-clamp-2">
                {errorMessage || 'Gagal'}
              </p>
              <button
                type="button"
                onClick={onRetryEngine}
                className="min-h-[28px] inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded bg-[#ffd23f] text-[#1c1408] text-[10px] font-semibold hover:bg-[#ffdc66] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Coba</span>
              </button>
            </div>
          )}
        </div>

        {/* Transport, live timecode, snap & zoom controls */}
        <div className="flex-1 min-w-0 flex flex-col justify-center gap-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[#23272e]">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] text-[#8b949e] truncate">
                {engineLabel} · {previewSize[0]}×{previewSize[1]} · {timeline.fps} FPS
              </p>
              <div className="flex flex-wrap items-baseline gap-2">
                <span
                  ref={timecodeElRef}
                  data-testid="timeline-timecode"
                  className="text-xl sm:text-2xl font-mono tabular-nums font-semibold tracking-tight text-[#f3f4f6] leading-none"
                >
                  {formatTimelineTimecode(initialPlayheadSec)}
                </span>
                <span className="text-xs font-mono tabular-nums text-[#6b7280]">
                  / {formatTimelineTimecode(totalSeconds)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-[#d1d5db] min-w-0">
              <span
                ref={activeSceneLabelElRef}
                className="font-semibold text-[#f3f4f6] truncate max-w-[180px]"
              >
                {sceneLabels[initialActiveSceneIdx] || `Adegan ${initialActiveSceneIdx + 1}`}
              </span>
              <span className="text-[#6b7280]" aria-hidden="true">
                ·
              </span>
              <span
                ref={previewSceneLabelElRef}
                className="font-mono tabular-nums text-[#ffd23f] shrink-0"
              >
                {initialActiveSceneIdx + 1}/{Math.max(1, timeline.starts.length)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Playback buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  syncFrameVisuals(0, false);
                  onScrubFrame(0, false);
                }}
                disabled={isRendering || engineStatus !== 'ready'}
                aria-label="Ke awal timeline"
                title="Ke awal (00:00)"
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-[#1c2026] border border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33] disabled:opacity-45 transition-colors cursor-pointer"
              >
                <SkipBack className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="timeline-toggle-play"
                onClick={onTogglePlay}
                disabled={isRendering || engineStatus !== 'ready'}
                aria-pressed={isPlaying}
                className={`min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 ${
                  isPlaying
                    ? 'bg-[#2a2f36] border border-[#3c434d] text-[#f3f4f6] hover:bg-[#333942]'
                    : 'bg-[#ffd23f] text-[#1c1408] hover:bg-[#ffdc66]'
                }`}
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Jeda</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Putar</span>
                  </>
                )}
              </button>
            </div>

            {/* Snap & Zoom controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="timeline-toggle-snap"
                onClick={() => setSnapEnabled((v) => !v)}
                aria-pressed={snapEnabled}
                title="Tempel otomatis ke batas adegan dan grid 0.5 detik"
                className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  snapEnabled
                    ? 'bg-[#2a2414] border-[#6b531b] text-[#ffd23f]'
                    : 'bg-[#1c2026] border-[#2c323b] text-[#9aa3ad] hover:text-[#e5e7eb]'
                }`}
              >
                <Magnet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Snap {snapEnabled ? 'Aktif' : 'Mati'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  hasManualZoomRef.current = true;
                  setPxPerSecond((v) => Math.max(MIN_PX_PER_SEC, Math.round(v * 0.8)));
                }}
                aria-label="Perkecil zoom timeline"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg bg-[#1c2026] border border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <input
                type="range"
                aria-label="Skala zoom timeline"
                min={MIN_PX_PER_SEC}
                max={MAX_PX_PER_SEC}
                step={4}
                value={pxPerSecond}
                onChange={(e) => {
                  hasManualZoomRef.current = true;
                  setPxPerSecond(Number(e.target.value));
                }}
                className="w-20 sm:w-24 accent-[#ffd23f] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => {
                  hasManualZoomRef.current = true;
                  setPxPerSecond((v) => Math.min(MAX_PX_PER_SEC, Math.round(v * 1.25)));
                }}
                aria-label="Perbesar zoom timeline"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg bg-[#1c2026] border border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleFitZoom}
                title="Sesuaikan seluruh durasi ke layar"
                className="min-h-[34px] inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-medium text-[#d1d5db] hover:bg-[#262b33] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Maximize2 className="w-3 h-3" aria-hidden="true" />
                <span>Pas</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main full-height multi-track timeline workspace */}
      <section
        aria-label="Area timeline multi-track"
        className="flex-1 min-h-[210px] rounded-xl bg-[#0e1014] border border-[#262b31] overflow-y-auto overflow-x-hidden flex items-start"
      >
        {/* Fixed left track header column */}
        <div className="w-[152px] sm:w-[208px] shrink-0 bg-[#15181e] border-r border-[#262b31] flex flex-col select-none">
          {/* Ruler corner */}
          <div className="h-9 px-3 border-b border-[#262b31] flex items-center justify-between text-[11px] font-medium text-[#8b949e]">
            <span>Track</span>
            <span className="font-mono tabular-nums">{pxPerSecond}px/d</span>
          </div>

          {/* Track 1: Adegan */}
          <div className="h-14 px-3 border-b border-[#23272e] flex items-center gap-2">
            <Film className="w-3.5 h-3.5 text-[#9aa3ad] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#e5e7eb] truncate">Adegan</p>
              <p className="text-[11px] text-[#8b949e] font-mono tabular-nums truncate">
                {timeline.starts.length} klip
              </p>
            </div>
          </div>

          {/* Track 2: Narator VO */}
          <div className="h-[72px] px-3 border-b border-[#23272e] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Mic className="w-3.5 h-3.5 text-[#ffd23f] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#f3f4f6] truncate">Narator</p>
                <p className="text-[11px] text-[#8b949e] font-mono tabular-nums truncate">
                  {audioAsset ? `${Math.round(narratorVolume * 100)}%` : 'Kosong'}
                </p>
              </div>
            </div>
            {audioAsset && (
              <button
                type="button"
                aria-label={narratorMuted ? 'Aktifkan suara narator' : 'Bisukan suara narator'}
                aria-pressed={narratorMuted}
                onClick={() => onUpdateNarratorMix({ muted: !narratorMuted })}
                className={`min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer shrink-0 ${
                  narratorMuted
                    ? 'bg-[#2a1517] border-[#7f2d32] text-[#fca5a5]'
                    : 'bg-[#1c2026] border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33]'
                }`}
              >
                {narratorMuted ? (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          {/* Track 3..N: SFX */}
          {sfxClips.length === 0 ? (
            <div className="h-[72px] px-3 flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#7dd3fc] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#e5e7eb] truncate">SFX</p>
                <p className="text-[11px] text-[#8b949e] truncate">Belum ada</p>
              </div>
            </div>
          ) : (
            sfxClips.map((clip, idx) => (
              <div
                key={`header-${clip.id}`}
                onClick={() => setSelected({ kind: 'sfx', id: clip.id })}
                className={`h-[72px] px-3 border-b border-[#23272e] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  selected?.kind === 'sfx' && selected.id === clip.id
                    ? 'bg-[#1a222b]'
                    : 'hover:bg-[#191d24]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-[#7dd3fc] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p
                      className="text-xs font-semibold text-[#e5e7eb] truncate"
                      title={clip.asset.fileName}
                    >
                      SFX {idx + 1}
                    </p>
                    <p className="text-[11px] text-[#8b949e] font-mono tabular-nums truncate">
                      {Math.round(clip.volume * 100)}%
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={
                    clip.muted
                      ? `Aktifkan SFX ${clip.asset.fileName}`
                      : `Bisukan SFX ${clip.asset.fileName}`
                  }
                  aria-pressed={Boolean(clip.muted)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateSfxClip(clip.id, { muted: !clip.muted });
                  }}
                  className={`min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer shrink-0 ${
                    clip.muted
                      ? 'bg-[#2a1517] border-[#7f2d32] text-[#fca5a5]'
                      : 'bg-[#1c2026] border-[#2c323b] text-[#d1d5db] hover:bg-[#262b33]'
                  }`}
                >
                  {clip.muted ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            ))
          )}
        </div>

        {/* Scrollable timeline lanes */}
        <div ref={scrollContainerRef} className="flex-1 overflow-x-auto overflow-y-hidden relative">
          <div style={{ width: `${timelineWidthPx}px` }} className="relative flex flex-col">
            {/* Interactive Time Ruler */}
            <div
              ref={rulerElRef}
              data-testid="timeline-ruler"
              role="slider"
              aria-label="Penggaris waktu timeline"
              aria-valuemin={0}
              aria-valuemax={Number(totalSeconds.toFixed(1))}
              aria-valuenow={Number(initialPlayheadSec.toFixed(2))}
              tabIndex={0}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              onPointerCancel={handleRulerPointerUp}
              className="relative h-9 bg-[#12151a] border-b border-[#262b31] cursor-ew-resize select-none touch-none"
            >
              {rulerTicks.map((tick) => (
                <div
                  key={`tick-${tick.seconds}`}
                  style={{ transform: `translate3d(${tick.positionPx}px, 0, 0)` }}
                  className="absolute left-0 bottom-0 flex flex-col items-start pointer-events-none"
                >
                  {tick.isMajor && (
                    <span className="pl-1 pb-0.5 text-[10px] font-mono tabular-nums text-[#8b949e] leading-none">
                      {tick.label}
                    </span>
                  )}
                  <div
                    className={`w-px ${
                      tick.isMajor ? 'h-2.5 bg-[#4b5563]' : 'h-1.5 bg-[#2d333d]'
                    }`}
                  />
                </div>
              ))}
            </div>

            {/* Subtle background grid lines & snap guide across lanes */}
            <div className="relative flex flex-col">
              {/* Vertical major tick grid lines */}
              <div className="absolute inset-0 pointer-events-none">
                {rulerTicks
                  .filter((t) => t.isMajor)
                  .map((tick) => (
                    <div
                      key={`grid-${tick.seconds}`}
                      style={{ transform: `translate3d(${tick.positionPx}px, 0, 0)` }}
                      className="absolute left-0 top-0 bottom-0 w-px bg-[#1c2128]"
                    />
                  ))}
                {/* End-of-video boundary line */}
                <div
                  style={{
                    transform: `translate3d(${secondsToPixels(totalSeconds, pxPerSecond)}px, 0, 0)`,
                  }}
                  className="absolute left-0 top-0 bottom-0 w-px bg-[#4b5563]"
                />
                {/* GPU-composited magnetic snap indicator line */}
                <div
                  ref={snapGuideElRef}
                  style={{ opacity: 0 }}
                  className="absolute left-0 top-0 bottom-0 w-0.5 bg-[#38bdf8] z-20 will-change-transform transition-opacity duration-75"
                />
              </div>

              {/* Lane 1: Video Scenes Strip */}
              <div className="relative h-14 border-b border-[#23272e]">
                {sceneBlocks.map((scene) => {
                  const isActive = scene.index === initialActiveSceneIdx;
                  return (
                    <button
                      key={`scene-${scene.index}`}
                      ref={(el) => {
                        sceneBtnRefs.current[scene.index] = el;
                      }}
                      type="button"
                      onClick={() => {
                        const f = Math.min(
                          Math.max(0, timeline.totalFrames - 1),
                          Math.round(scene.startSeconds * timeline.fps),
                        );
                        syncFrameVisuals(f, false);
                        onScrubFrame(f, false);
                      }}
                      title={`${scene.label} (${scene.durationSeconds.toFixed(1)} dtk)`}
                      style={{
                        left: `${scene.leftPx}px`,
                        width: `${Math.max(12, scene.widthPx - 2)}px`,
                      }}
                      className={`absolute top-2 bottom-2 rounded-md border px-2 flex items-center justify-between gap-1 overflow-hidden text-left cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#252a33] border-[#ffd23f] text-[#f3f4f6]'
                          : 'bg-[#191d24] border-[#2c323b] text-[#d1d5db] hover:bg-[#20252d]'
                      }`}
                    >
                      <span className="text-[11px] font-semibold truncate">{scene.label}</span>
                      {scene.widthPx > 72 && (
                        <span className="text-[10px] font-mono tabular-nums text-[#8b949e] shrink-0">
                          {scene.durationSeconds.toFixed(1)}s
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Lane 2: Narrator VO Track */}
              <div className="relative h-[72px] border-b border-[#23272e]">
                {!audioAsset || !narratorGeo ? (
                  <button
                    type="button"
                    onClick={() => narratorInputRef.current?.click()}
                    disabled={isRendering || isDecodingAudio}
                    className="absolute inset-x-3 top-2.5 bottom-2.5 rounded-lg border border-dashed border-[#3a3320] bg-[#16140f] text-xs text-[#cbb87c] hover:bg-[#1e1b13] hover:border-[#6b531b] transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Klik untuk unggah suara narator (MP3 / M4A / WAV)</span>
                  </button>
                ) : (
                  <div
                    data-testid="timeline-narrator-clip"
                    role="button"
                    tabIndex={0}
                    aria-label={`Klip narator ${audioAsset.fileName}, mulai ${narratorOffsetSeconds.toFixed(2)} detik`}
                    onPointerDown={(e) => startClipDrag(e, 'narrator', narratorOffsetSeconds)}
                    onPointerMove={moveClipDrag}
                    onPointerUp={endClipDrag}
                    onPointerCancel={endClipDrag}
                    onClick={() => setSelected({ kind: 'narrator' })}
                    style={{
                      left: `${narratorGeo.leftPx}px`,
                      width: `${narratorGeo.widthPx}px`,
                    }}
                    className={`absolute top-2 bottom-2 rounded-lg border overflow-hidden select-none touch-none cursor-grab will-change-transform ${
                      narratorMuted
                        ? 'bg-[#22201b] border-[#524831] opacity-55'
                        : selected?.kind === 'narrator'
                          ? 'bg-[#312811] border-[#ffd23f]'
                          : 'bg-[#292211] border-[#8c6c1d] hover:border-[#ffd23f]'
                    }`}
                  >
                    <WaveformCanvas
                      peaks={narratorPeaks}
                      color={narratorMuted ? '#9aa3ad' : '#ffd23f'}
                      widthPx={narratorGeo.widthPx}
                      heightPx={54}
                    />
                    <div className="relative z-10 px-2 py-1 flex items-center justify-between gap-2 bg-gradient-to-b from-[#17130a]/85 to-transparent">
                      <span className="text-[11px] font-semibold text-[#fef3c7] truncate">
                        {audioAsset.fileName}
                        {isArranged ? ' (terpotong)' : ''}
                      </span>
                      <span
                        ref={narratorTimeLabelRef}
                        className="text-[10px] font-mono tabular-nums text-[#fde68a] shrink-0"
                      >
                        {narratorOffsetSeconds.toFixed(2)}s
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Lane 3..N: SFX Tracks */}
              {sfxClips.length === 0 ? (
                <div className="relative h-[72px]">
                  <button
                    type="button"
                    onClick={() => sfxInputRef.current?.click()}
                    disabled={isRendering || isDecodingSfx}
                    className="absolute inset-x-3 top-2.5 bottom-2.5 rounded-lg border border-dashed border-[#24414f] bg-[#10181d] text-xs text-[#89bfd9] hover:bg-[#142027] hover:border-[#39738f] transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Klik untuk tambah efek suara / SFX lalu geser posisinya</span>
                  </button>
                </div>
              ) : (
                sfxClips.map((clip) => {
                  const geo = computeClipBarGeometry(
                    clip.startSeconds,
                    clip.asset.durationSeconds,
                    totalSeconds,
                    pxPerSecond,
                  );
                  const isSelected = selected?.kind === 'sfx' && selected.id === clip.id;
                  return (
                    <div
                      key={`lane-${clip.id}`}
                      className="relative h-[72px] border-b border-[#23272e]"
                    >
                      <div
                        data-testid="timeline-sfx-clip"
                        role="button"
                        tabIndex={0}
                        aria-label={`Klip SFX ${clip.asset.fileName}, mulai ${clip.startSeconds.toFixed(2)} detik`}
                        onPointerDown={(e) => startClipDrag(e, 'sfx', clip.startSeconds, clip.id)}
                        onPointerMove={moveClipDrag}
                        onPointerUp={endClipDrag}
                        onPointerCancel={endClipDrag}
                        onClick={() => setSelected({ kind: 'sfx', id: clip.id })}
                        style={{
                          left: `${geo.leftPx}px`,
                          width: `${geo.widthPx}px`,
                        }}
                        className={`absolute top-2 bottom-2 rounded-lg border overflow-hidden select-none touch-none cursor-grab will-change-transform ${
                          clip.muted
                            ? 'bg-[#192024] border-[#384752] opacity-55'
                            : isSelected
                              ? 'bg-[#123344] border-[#7dd3fc]'
                              : 'bg-[#112936] border-[#2d6d8c] hover:border-[#7dd3fc]'
                        }`}
                      >
                        <WaveformCanvas
                          peaks={sfxPeaksById[clip.id] ?? []}
                          color={clip.muted ? '#8b949e' : '#38bdf8'}
                          widthPx={geo.widthPx}
                          heightPx={54}
                        />
                        <div className="relative z-10 px-2 py-1 flex items-center justify-between gap-2 bg-gradient-to-b from-[#0b1820]/85 to-transparent">
                          <span className="text-[11px] font-semibold text-[#e0f2fe] truncate">
                            {clip.asset.fileName}
                          </span>
                          <span
                            ref={(el) => {
                              sfxTimeLabelRefs.current[clip.id] = el;
                            }}
                            className="text-[10px] font-mono tabular-nums text-[#bae6fd] shrink-0"
                          >
                            {clip.startSeconds.toFixed(2)}s
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Global GPU-composited Playhead line spanning ruler + all tracks */}
            <div
              ref={playheadElRef}
              style={{ transform: `translate3d(${initialPlayheadLeftPx}px, 0, 0)` }}
              className="absolute left-0 top-0 bottom-0 w-px bg-[#ffd23f] pointer-events-none z-30 will-change-transform"
            >
              <div className="w-3 h-3 -ml-[5.5px] rounded-b-sm bg-[#ffd23f]" />
            </div>
          </div>
        </div>
      </section>

      {/* Compact docked Clip Inspector Bar */}
      <section
        aria-label="Inspektor klip terpilih"
        className="shrink-0 min-h-[48px] rounded-xl bg-[#181b20] border border-[#262b31] px-3.5 py-2 flex items-center"
      >
        <div className="w-full">
        {selected?.kind === 'narrator' && audioAsset ? (
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2">
              <Mic className="w-3.5 h-3.5 text-[#fde68a] shrink-0" aria-hidden="true" />
              <p className="text-xs font-semibold text-[#fde68a] truncate">{audioAsset.fileName}</p>
              <span className="hidden sm:inline text-[11px] text-[#8b949e] font-mono tabular-nums shrink-0">
                · {formatDurationSeconds(effectiveAudioDuration)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-1.5 text-xs text-[#9aa3ad]">
                <span>Mulai</span>
                <input
                  type="number"
                  min={0}
                  max={Number(totalSeconds.toFixed(1))}
                  step={0.1}
                  value={narratorOffsetSeconds}
                  disabled={isRendering}
                  onChange={(e) =>
                    onUpdateNarratorMix({
                      offsetSeconds: Number.isFinite(Number(e.target.value))
                        ? Number(e.target.value)
                        : 0,
                    })
                  }
                  className="w-16 min-h-[32px] rounded-lg bg-[#111317] border border-[#2c323b] px-2 text-xs font-mono tabular-nums text-[#f3f4f6] focus:outline-none focus:border-[#ffd23f]"
                />
              </label>

              <label className="flex items-center gap-1.5 text-xs text-[#9aa3ad]">
                <span>Vol</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(narratorVolume * 100)}
                  disabled={isRendering}
                  onChange={(e) =>
                    onUpdateNarratorMix({ volume: Number(e.target.value) / 100 })
                  }
                  className="w-20 accent-[#ffd23f] cursor-pointer"
                />
                <span className="w-8 text-right font-mono tabular-nums text-[#f3f4f6]">
                  {Math.round(narratorVolume * 100)}%
                </span>
              </label>

              <button
                type="button"
                onClick={() =>
                  onUpdateNarratorMix({
                    offsetSeconds: Number(
                      (currentFrameRef.current / Math.max(1, timeline.fps)).toFixed(2),
                    ),
                  })
                }
                disabled={isRendering}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#262b33] cursor-pointer whitespace-nowrap shrink-0"
              >
                Di Playhead
              </button>

              <button
                type="button"
                onClick={onRemoveNarrator}
                disabled={isRendering}
                className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2a1517] border border-[#7f2d32] text-xs font-semibold text-[#fecaca] hover:bg-[#381c1f] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        ) : selectedSfxClip ? (
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#bae6fd] shrink-0" aria-hidden="true" />
              <p className="text-xs font-semibold text-[#bae6fd] truncate">
                {selectedSfxClip.asset.fileName}
              </p>
              <span className="hidden sm:inline text-[11px] text-[#8b949e] font-mono tabular-nums shrink-0">
                · {formatDurationSeconds(selectedSfxClip.asset.durationSeconds)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-1.5 text-xs text-[#9aa3ad]">
                <span>Mulai</span>
                <input
                  type="number"
                  min={0}
                  max={Number(totalSeconds.toFixed(1))}
                  step={0.1}
                  value={selectedSfxClip.startSeconds}
                  disabled={isRendering}
                  onChange={(e) =>
                    onUpdateSfxClip(selectedSfxClip.id, {
                      startSeconds: Number.isFinite(Number(e.target.value))
                        ? Number(e.target.value)
                        : 0,
                    })
                  }
                  className="w-16 min-h-[32px] rounded-lg bg-[#111317] border border-[#2c323b] px-2 text-xs font-mono tabular-nums text-[#f3f4f6] focus:outline-none focus:border-[#7dd3fc]"
                />
              </label>

              <label className="flex items-center gap-1.5 text-xs text-[#9aa3ad]">
                <span>Vol</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(selectedSfxClip.volume * 100)}
                  disabled={isRendering}
                  onChange={(e) =>
                    onUpdateSfxClip(selectedSfxClip.id, {
                      volume: Number(e.target.value) / 100,
                    })
                  }
                  className="w-20 accent-[#7dd3fc] cursor-pointer"
                />
                <span className="w-8 text-right font-mono tabular-nums text-[#f3f4f6]">
                  {Math.round(selectedSfxClip.volume * 100)}%
                </span>
              </label>

              <button
                type="button"
                onClick={() =>
                  onUpdateSfxClip(selectedSfxClip.id, {
                    startSeconds: Number(
                      (currentFrameRef.current / Math.max(1, timeline.fps)).toFixed(2),
                    ),
                  })
                }
                disabled={isRendering}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#262b33] cursor-pointer whitespace-nowrap shrink-0"
              >
                Di Playhead
              </button>

              <button
                type="button"
                onClick={() => onDuplicateSfxClip(selectedSfxClip.id)}
                disabled={isRendering}
                className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#262b33] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Duplikat</span>
              </button>

              <button
                type="button"
                onClick={() => onRemoveSfxClip(selectedSfxClip.id)}
                disabled={isRendering}
                className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2a1517] border border-[#7f2d32] text-xs font-semibold text-[#fecaca] hover:bg-[#381c1f] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#9aa3ad] truncate">
            Pilih atau geser klip Narator maupun SFX di atas untuk mengatur posisi, volume, duplikat, atau mute. Tekan Spasi untuk putar / jeda.
          </p>
        )}
        </div>
      </section>
    </div>
  );
}
