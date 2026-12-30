import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Merge,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  DEFAULT_MIN_SILENCE_SECONDS,
  DEFAULT_SENSITIVITY,
  addCutPoint,
  buildSegmentsFromCutPoints,
  computeWaveformPeaks,
  detectSilenceCutPoints,
  matchSegmentsToStory,
  mergeSegments,
  moveCutPoint,
  removeCutPoint,
  sensitivityToThresholdDb,
  splitSegment,
  type AudioSegment,
  type StorySegmentMatch,
} from '../utils/audioSplitter';
import { mixBufferToMono } from '../utils/audioProcessor';
import { getShotDisplayLabel } from '../utils/engineHelpers';
import type { Story } from '../types/story';

interface AudioSplitterProps {
  sourceBuffer: AudioBuffer;
  story: Story;
  isArranged: boolean;
  arrangeNotice: string | null;
  disabled: boolean;
  onApplyArrangement: (match: StorySegmentMatch) => void;
  onResetArrangement: () => void;
}

const WAVEFORM_BARS = 140;

function formatSecShort(sec: number): string {
  return `${Math.max(0, sec).toFixed(2)} dtk`;
}

export function AudioSplitter({
  sourceBuffer,
  story,
  isArranged,
  arrangeNotice,
  disabled,
  onApplyArrangement,
  onResetArrangement,
}: AudioSplitterProps) {
  const [sensitivity, setSensitivity] = useState<number>(DEFAULT_SENSITIVITY);
  const [minSilence, setMinSilence] = useState<number>(DEFAULT_MIN_SILENCE_SECONDS);
  const [cutPoints, setCutPoints] = useState<number[]>([]);
  const [playingSegmentIdx, setPlayingSegmentIdx] = useState<number | null>(null);
  const [draggingCutIdx, setDraggingCutIdx] = useState<number | null>(null);

  const waveformRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef<boolean>(false);
  const playCtxRef = useRef<AudioContext | null>(null);
  const playSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const duration = sourceBuffer.duration;
  const monoSamples = useMemo(() => mixBufferToMono(sourceBuffer), [sourceBuffer]);
  const peaks = useMemo(() => computeWaveformPeaks(monoSamples, WAVEFORM_BARS), [monoSamples]);

  // Stop any segment audition playback on unmount or when source audio changes
  const stopSegmentPlayback = () => {
    if (playSourceRef.current) {
      try {
        playSourceRef.current.onended = null;
        playSourceRef.current.stop();
        playSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      playSourceRef.current = null;
    }
    if (playCtxRef.current) {
      void playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
    setPlayingSegmentIdx(null);
  };

  useEffect(() => {
    return () => {
      stopSegmentPlayback();
    };
  }, [sourceBuffer]);

  // Auto-detect silence cuts whenever a new sourceBuffer loads
  useEffect(() => {
    const detected = detectSilenceCutPoints(monoSamples, sourceBuffer.sampleRate, {
      sensitivity: DEFAULT_SENSITIVITY,
      minSilenceSeconds: DEFAULT_MIN_SILENCE_SECONDS,
    });
    setSensitivity(DEFAULT_SENSITIVITY);
    setMinSilence(DEFAULT_MIN_SILENCE_SECONDS);
    setCutPoints(detected);
  }, [monoSamples, sourceBuffer.sampleRate]);

  const runDetection = (nextSensitivity: number, nextMinSilence: number) => {
    stopSegmentPlayback();
    const detected = detectSilenceCutPoints(monoSamples, sourceBuffer.sampleRate, {
      sensitivity: nextSensitivity,
      minSilenceSeconds: nextMinSilence,
    });
    setCutPoints(detected);
  };

  const segments = useMemo(
    () => buildSegmentsFromCutPoints(cutPoints, duration),
    [cutPoints, duration],
  );

  const match = useMemo(
    () => matchSegmentsToStory(story, segments),
    [story, segments],
  );

  const thresholdDb = Math.round(sensitivityToThresholdDb(sensitivity));

  const playSegment = (segment: AudioSegment) => {
    if (playingSegmentIdx === segment.index) {
      stopSegmentPlayback();
      return;
    }

    stopSegmentPlayback();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const node = ctx.createBufferSource();
      node.buffer = sourceBuffer;
      node.connect(ctx.destination);
      node.onended = () => {
        setPlayingSegmentIdx((curr) => (curr === segment.index ? null : curr));
        if (playCtxRef.current === ctx) {
          void ctx.close().catch(() => {});
          playCtxRef.current = null;
          playSourceRef.current = null;
        }
      };
      playCtxRef.current = ctx;
      playSourceRef.current = node;
      setPlayingSegmentIdx(segment.index);
      node.start(0, segment.start, Math.max(0.02, segment.duration));
    } catch {
      stopSegmentPlayback();
    }
  };

  const clientXToTime = (clientX: number): number => {
    const el = waveformRef.current;
    if (!el || duration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return ratio * duration;
  };

  const handleWaveformClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (disabled || didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    const targetTime = clientXToTime(event.clientX);
    stopSegmentPlayback();
    setCutPoints((prev) => addCutPoint(prev, targetTime, duration));
  };

  const handleHandlePointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    cutIdx: number,
  ) => {
    if (disabled) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    didDragRef.current = true;
    setDraggingCutIdx(cutIdx);
    stopSegmentPlayback();
  };

  const handleHandlePointerMove = (
    event: ReactPointerEvent<HTMLButtonElement>,
    cutIdx: number,
  ) => {
    if (draggingCutIdx !== cutIdx || disabled) return;
    event.stopPropagation();
    const nextTime = clientXToTime(event.clientX);
    setCutPoints((prev) => moveCutPoint(prev, cutIdx, nextTime, duration));
  };

  const handleHandlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingCutIdx(null);
    window.setTimeout(() => {
      didDragRef.current = false;
    }, 0);
  };

  const handleAddCutLongest = () => {
    if (disabled || segments.length === 0) return;
    stopSegmentPlayback();
    let longestIdx = 0;
    for (let i = 1; i < segments.length; i++) {
      if (segments[i].duration > segments[longestIdx].duration) {
        longestIdx = i;
      }
    }
    setCutPoints((prev) => splitSegment(prev, longestIdx, duration));
  };

  return (
    <div
      data-testid="audio-splitter"
      className="rounded-lg bg-[#121519] border border-[#2c323b] p-4 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-[#f3f4f6] flex items-center gap-2">
            <Scissors className="w-4 h-4 text-[#ffd23f]" aria-hidden="true" />
            Potong suara otomatis
          </h3>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            Deteksi jeda hening langsung di browser. Geser garis potong, ketuk gelombang untuk
            menambah, atau gabung dan pecah potongan sesuai adegan.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => runDetection(sensitivity, minSilence)}
            disabled={disabled}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-medium text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            Deteksi Ulang
          </button>
          <button
            type="button"
            onClick={handleAddCutLongest}
            disabled={disabled}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-medium text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Tambah Potong
          </button>
        </div>
      </div>

      {/* Sliders: Sensitivity & Minimum Silence Length */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <label htmlFor="silence-sensitivity" className="text-[#d1d5db] font-medium">
              Sensitivitas jeda
            </label>
            <span className="font-mono tabular-nums text-[#9aa3ad]">
              {sensitivity}% ({thresholdDb} dB)
            </span>
          </div>
          <input
            id="silence-sensitivity"
            type="range"
            min={0}
            max={100}
            step={1}
            value={sensitivity}
            disabled={disabled}
            onChange={(e) => {
              const next = Number(e.target.value);
              setSensitivity(next);
              runDetection(next, minSilence);
            }}
            className="w-full accent-[#ffd23f] cursor-pointer disabled:opacity-45"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <label htmlFor="silence-min-duration" className="text-[#d1d5db] font-medium">
              Panjang jeda minimum
            </label>
            <span className="font-mono tabular-nums text-[#9aa3ad]">
              {minSilence.toFixed(2)} dtk
            </span>
          </div>
          <input
            id="silence-min-duration"
            type="range"
            min={0.1}
            max={1.5}
            step={0.05}
            value={minSilence}
            disabled={disabled}
            onChange={(e) => {
              const next = Number(e.target.value);
              setMinSilence(next);
              runDetection(sensitivity, next);
            }}
            className="w-full accent-[#ffd23f] cursor-pointer disabled:opacity-45"
          />
        </div>
      </div>

      {/* Interactive Waveform with draggable cut lines */}
      <div className="space-y-2">
        <div
          ref={waveformRef}
          onClick={handleWaveformClick}
          role="region"
          aria-label="Gelombang audio dengan garis potong"
          data-testid="audio-waveform"
          className="relative h-28 w-full rounded-lg bg-[#0d1013] border border-[#262b31] overflow-hidden select-none cursor-crosshair"
        >
          {/* Alternating segment tint backgrounds */}
          {segments.map((seg) => {
            const leftPct = duration > 0 ? (seg.start / duration) * 100 : 0;
            const widthPct = duration > 0 ? (seg.duration / duration) * 100 : 100;
            const isPlayingThis = playingSegmentIdx === seg.index;
            return (
              <div
                key={`bg-${seg.index}`}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className={`absolute top-0 bottom-0 pointer-events-none transition-colors ${
                  isPlayingThis
                    ? 'bg-[#ffd23f]/15'
                    : seg.index % 2 === 0
                      ? 'bg-white/[0.015]'
                      : 'bg-transparent'
                }`}
              >
                <span className="absolute top-1 left-1.5 text-[10px] font-mono tabular-nums text-[#9aa3ad]">
                  P{seg.index + 1}
                </span>
              </div>
            );
          })}

          {/* Waveform bars */}
          <div className="absolute inset-0 flex items-center gap-px px-0.5 pointer-events-none">
            {peaks.map((amp, i) => {
              const barTime = ((i + 0.5) / peaks.length) * duration;
              const seg = segments.find((s) => barTime >= s.start && barTime <= s.end);
              const isPlayingBar = seg && playingSegmentIdx === seg.index;
              const heightPct = Math.max(4, Math.round(amp * 78));
              return (
                <div
                  key={i}
                  style={{ height: `${heightPct}%` }}
                  className={`flex-1 rounded-[1px] ${
                    isPlayingBar
                      ? 'bg-[#ffd23f]'
                      : seg && seg.index % 2 === 1
                        ? 'bg-[#6b7788]'
                        : 'bg-[#4b5563]'
                  }`}
                />
              );
            })}
          </div>

          {/* Draggable vertical cut lines */}
          {cutPoints.map((cutTime, idx) => {
            const leftPct = duration > 0 ? (cutTime / duration) * 100 : 0;
            const isDragging = draggingCutIdx === idx;
            return (
              <button
                key={`cut-${idx}`}
                type="button"
                aria-label={`Geser garis potong ${idx + 1} di ${formatSecShort(cutTime)}`}
                data-testid={`cut-handle-${idx}`}
                onPointerDown={(e) => handleHandlePointerDown(e, idx)}
                onPointerMove={(e) => handleHandlePointerMove(e, idx)}
                onPointerUp={handleHandlePointerUp}
                onPointerCancel={handleHandlePointerUp}
                onClick={(e) => e.stopPropagation()}
                style={{ left: `${leftPct}%` }}
                className="absolute top-0 bottom-0 -translate-x-1/2 w-7 flex items-center justify-center touch-none cursor-ew-resize group focus:outline-none z-10"
              >
                <span
                  className={`h-full w-[2px] transition-colors ${
                    isDragging
                      ? 'bg-white shadow-[0_0_8px_rgba(255,210,63,0.9)]'
                      : 'bg-[#ffd23f] group-hover:bg-white'
                  }`}
                />
                <span
                  className={`absolute bottom-1.5 w-3.5 h-3.5 rounded-full border-2 transition-transform ${
                    isDragging
                      ? 'bg-white border-[#ffd23f] scale-110'
                      : 'bg-[#ffd23f] border-[#111315] group-hover:scale-110'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Removable cut-point chips */}
        {cutPoints.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {cutPoints.map((cutTime, idx) => (
              <button
                key={`chip-${idx}`}
                type="button"
                disabled={disabled}
                onClick={() => {
                  stopSegmentPlayback();
                  setCutPoints((prev) => removeCutPoint(prev, idx));
                }}
                aria-label={`Hapus garis potong ${idx + 1}`}
                className="min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1c2026] border border-[#2c323b] text-[11px] font-mono tabular-nums text-[#d1d5db] hover:bg-[#2a1517] hover:border-[#7f2d32] hover:text-[#fecaca] disabled:opacity-45 cursor-pointer transition-colors"
              >
                <span>G{idx + 1} · {cutTime.toFixed(2)} dtk</span>
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Match count readout & mismatch warning */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#d1d5db] font-medium font-mono tabular-nums">
            Potongan: {segments.length} · Adegan isi: {match.targetShotIndices.length}
            {match.cardShotIndices.length > 0 && (
              <span className="ml-1.5 text-[#9aa3ad] font-sans font-normal">
                (+{match.cardShotIndices.length} kartu tetap hening)
              </span>
            )}
          </span>
          <span className="text-[#9aa3ad] font-mono tabular-nums">
            Total durasi baru: {match.totalDurationSeconds.toFixed(2)} dtk
          </span>
        </div>

        {!match.isMatched && (
          <div
            role="status"
            data-testid="segment-mismatch-warning"
            className="rounded-lg bg-[#251f11] border border-[#6b531b] px-3.5 py-2.5 flex items-start gap-2.5 text-[#fde68a]"
          >
            <AlertTriangle className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed">
              {match.targetShotIndices.length === 0
                ? 'Cerita tidak memiliki adegan isi selain kartu intro/outro.'
                : match.diff > 0
                  ? `Jumlah potongan (${segments.length}) lebih banyak ${match.diff} dari adegan isi (${match.targetShotIndices.length}). Gabung potongan yang berdekatan atau hapus garis potong.`
                  : `Jumlah potongan (${segments.length}) kurang ${Math.abs(match.diff)} dari adegan isi (${match.targetShotIndices.length}). Pecah potongan atau ketuk gelombang untuk menambah garis potong.`}
            </p>
          </div>
        )}
      </div>

      {/* Per-segment audition, split, and merge controls */}
      <ul className="divide-y divide-[#262b31] border-t border-b border-[#262b31]">
        {segments.map((seg) => {
          const isPlayingThis = playingSegmentIdx === seg.index;
          const mappedShotIdx = match.targetShotIndices[seg.index];
          const mappedShot = mappedShotIdx !== undefined ? story.shots[mappedShotIdx] : null;
          const canMergeNext = seg.index < segments.length - 1;
          const canSplit = seg.duration >= 0.2;

          return (
            <li
              key={`seg-${seg.index}`}
              data-testid={`audio-segment-${seg.index}`}
              className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-semibold text-[#f3f4f6]">Potongan {seg.index + 1}</span>
                  <span className="font-mono tabular-nums text-[#9aa3ad]">
                    {seg.start.toFixed(2)}–{seg.end.toFixed(2)} dtk ({seg.duration.toFixed(2)} dtk)
                  </span>
                </div>
                <div className="text-[11px] text-[#8b949e] truncate">
                  {mappedShot
                    ? `→ Adegan ${mappedShotIdx + 1} · ${getShotDisplayLabel(mappedShot)}`
                    : '→ Belum ada adegan pasangan'}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => playSegment(seg)}
                  aria-label={isPlayingThis ? `Hentikan potongan ${seg.index + 1}` : `Putar potongan ${seg.index + 1}`}
                  className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    isPlayingThis
                      ? 'bg-[#ffd23f] border-[#ffd23f] text-[#1a1308]'
                      : 'bg-[#1f2329] border-[#2c323b] text-[#e5e7eb] hover:bg-[#272c34]'
                  }`}
                >
                  {isPlayingThis ? (
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  )}
                  <span>{isPlayingThis ? 'Henti' : 'Putar'}</span>
                </button>

                <button
                  type="button"
                  disabled={disabled || !canSplit}
                  onClick={() => {
                    stopSegmentPlayback();
                    setCutPoints((prev) => splitSegment(prev, seg.index, duration));
                  }}
                  aria-label={`Pecah potongan ${seg.index + 1}`}
                  className="min-h-[38px] inline-flex items-center gap-1 px-2.5 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-medium text-[#d1d5db] hover:bg-[#272c34] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
                  Pecah
                </button>

                {canMergeNext && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      stopSegmentPlayback();
                      setCutPoints((prev) => mergeSegments(prev, seg.index));
                    }}
                    aria-label={`Gabung potongan ${seg.index + 1} dengan ${seg.index + 2}`}
                    className="min-h-[38px] inline-flex items-center gap-1 px-2.5 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-medium text-[#d1d5db] hover:bg-[#272c34] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <Merge className="w-3.5 h-3.5" aria-hidden="true" />
                    Gabung
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Apply arrangement action row */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            stopSegmentPlayback();
            onApplyArrangement(match);
          }}
          disabled={disabled || !match.isMatched}
          data-testid="apply-audio-scenes-btn"
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#ffd23f] text-[#1a1308] text-sm font-bold hover:bg-[#ffdc66] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
        >
          Pasangkan ke adegan
        </button>

        {isArranged && (
          <button
            type="button"
            onClick={() => {
              stopSegmentPlayback();
              onResetArrangement();
            }}
            disabled={disabled}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Kembali ke audio asli
          </button>
        )}
      </div>

      {arrangeNotice && (
        <div
          role="status"
          data-testid="arrange-notice"
          className="rounded-lg bg-[#11241a] border border-[#1f5c3a] px-3.5 py-2.5 flex items-start gap-2 text-[#bbf7d0]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed">{arrangeNotice}</p>
        </div>
      )}
    </div>
  );
}
