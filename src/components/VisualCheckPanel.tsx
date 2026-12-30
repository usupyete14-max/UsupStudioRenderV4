import { useState } from 'react';
import { AlertTriangle, Camera, Loader2 } from 'lucide-react';
import { computeVisualCheckTimes, type VisualCheckScene } from '../utils/enginePackage';
import type { EnginePackageSandboxClient } from '../utils/enginePackageSandbox';

interface VisualCheckThumb extends VisualCheckScene {
  dataUrl: string;
}

interface VisualCheckPanelProps {
  packageName: string;
  storyData: unknown;
  durationSeconds: number;
  engineReady: boolean;
  disabled: boolean;
  getClient: () => EnginePackageSandboxClient | null;
  onJumpToTime: (tSeconds: number) => void;
}

export function VisualCheckPanel({
  packageName,
  storyData,
  durationSeconds,
  engineReady,
  disabled,
  getClient,
  onJumpToTime,
}: VisualCheckPanelProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<VisualCheckThumb[]>([]);

  const handleRunCheck = async () => {
    const client = getClient();
    if (!client || !engineReady || isRunning || disabled) return;

    setIsRunning(true);
    setErrorMessage(null);
    setThumbs([]);

    const scenes = computeVisualCheckTimes(storyData, durationSeconds, 3);
    const collected: VisualCheckThumb[] = [];

    try {
      const offscreen = document.createElement('canvas');
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        throw new Error('Browser gagal membuat kanvas thumbnail.');
      }

      for (let i = 0; i < scenes.length; i++) {
        const scene = scenes[i];
        setProgressText(`Mengambil adegan ${i + 1} / ${scenes.length}...`);
        const bitmap = await client.renderAt(scene.sampleTimeSeconds);
        try {
          const targetW = 180;
          const targetH = Math.max(
            64,
            Math.round((bitmap.height / Math.max(1, bitmap.width)) * targetW),
          );
          if (offscreen.width !== targetW || offscreen.height !== targetH) {
            offscreen.width = targetW;
            offscreen.height = targetH;
          }
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          collected.push({
            ...scene,
            dataUrl: offscreen.toDataURL('image/jpeg', 0.8),
          });
          setThumbs([...collected]);
        } finally {
          bitmap.close();
        }
      }
      setProgressText(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menjalankan Cek Visual.',
      );
      setProgressText(null);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <section
      id="cek-visual"
      data-testid="visual-check-panel"
      aria-label="Cek Visual per adegan"
      className="scroll-mt-20 rounded-xl bg-[#181b20] border border-[#24414f] p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <h2 className="text-base font-semibold text-[#f3f4f6] flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#7dd3fc] shrink-0" aria-hidden="true" />
            <span>Cek Visual</span>
          </h2>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            Ambil satu thumbnail per adegan dari <strong className="text-[#e5e7eb]">{packageName}</strong>{' '}
            pada 70% durasi tiap adegan (bawaan 3 detik per adegan). Klik thumbnail untuk melompat ke waktu tersebut.
          </p>
        </div>

        <button
          type="button"
          data-testid="btn-visual-check"
          onClick={() => void handleRunCheck()}
          disabled={!engineReady || disabled || isRunning}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#162933] border border-[#2d586b] text-xs font-semibold text-[#bae6fd] hover:bg-[#1c3442] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {isRunning ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Memproses...
            </>
          ) : (
            <>
              <Camera className="w-4 h-4" aria-hidden="true" />
              Cek Visual
            </>
          )}
        </button>
      </div>

      {progressText && (
        <p className="text-xs text-[#bae6fd] font-mono tabular-nums">{progressText}</p>
      )}

      {errorMessage && (
        <div
          role="alert"
          data-testid="visual-check-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-4 py-3 flex items-start gap-2.5 text-[#fecaca]"
        >
          <AlertTriangle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed break-words">{errorMessage}</p>
        </div>
      )}

      {thumbs.length > 0 && (
        <div
          data-testid="visual-check-grid"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
        >
          {thumbs.map((thumb) => (
            <button
              key={`vc-${thumb.index}`}
              type="button"
              data-testid={`visual-check-thumb-${thumb.index}`}
              onClick={() => onJumpToTime(thumb.sampleTimeSeconds)}
              className="group text-left rounded-lg overflow-hidden bg-[#101216] border border-[#2c323b] hover:border-[#7dd3fc] transition-colors cursor-pointer"
            >
              <div className="aspect-[9/16] bg-black overflow-hidden">
                <img
                  src={thumb.dataUrl}
                  alt={`${thumb.label} (${thumb.sampleTimeSeconds.toFixed(1)} dtk)`}
                  className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform"
                />
              </div>
              <div className="px-2.5 py-2 space-y-0.5">
                <p className="text-[11px] font-semibold text-[#e5e7eb] truncate">
                  {thumb.label}
                </p>
                <p className="text-[10px] font-mono tabular-nums text-[#8b949e]">
                  t = {thumb.sampleTimeSeconds.toFixed(2)} dtk (70%)
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
