import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Info,
  Loader2,
  RotateCcw,
  Settings,
  Square,
  Wand2,
} from 'lucide-react';
import type { GenerateStoryProgress, VisualReviewChange } from '../utils/geminiStory';

interface ScriptGeneratorPanelProps {
  scriptText: string;
  providerLabel: string;
  modelLabel: string;
  usingBrowserKey?: boolean;
  activeSkillName?: string | null;
  isGenerating: boolean;
  progress: GenerateStoryProgress | null;
  errorMessage: string | null;
  errorShowSettings: boolean;
  successMessage: string | null;
  fallbackNote: string | null;
  visualReviewSummary: string | null;
  visualReviewChanges: VisualReviewChange[];
  visualReviewRounds: number;
  visualReviewSkippedReason: string | null;
  canRevertVisualFixes: boolean;
  disabled: boolean;
  onChangeScript: (value: string) => void;
  onGenerate: () => void;
  onCancel: () => void;
  onRevertVisualFixes: () => void;
  onOpenSettings: () => void;
}

function getProgressLabel(progress: GenerateStoryProgress | null): string {
  if (!progress) return 'Menyiapkan proses AI...';
  switch (progress.phase) {
    case 'planning':
      return 'Merencanakan alur adegan & lokasi dari naskah...';
    case 'repairing':
      return `Memperbaiki error JSON (percobaan ${progress.attempt}/${progress.maxRepairs})...`;
    case 'capturing':
      return `Mengambil 1 gambar tengah tiap adegan (putaran ${progress.reviewRound ?? 1}/${progress.maxReviewRounds ?? 2})...`;
    case 'reviewing':
      return `AI memeriksa hasil gambar adegan (putaran ${progress.reviewRound ?? 1}/${progress.maxReviewRounds ?? 2})...`;
    default:
      return 'Menulis JSON cerita sesuai rencana & PANDUAN_JSON.md...';
  }
}

export function ScriptGeneratorPanel({
  scriptText,
  providerLabel,
  modelLabel,
  usingBrowserKey = false,
  activeSkillName = null,
  isGenerating,
  progress,
  errorMessage,
  errorShowSettings,
  successMessage,
  fallbackNote,
  visualReviewSummary,
  visualReviewChanges,
  visualReviewRounds,
  visualReviewSkippedReason,
  canRevertVisualFixes,
  disabled,
  onChangeScript,
  onGenerate,
  onCancel,
  onRevertVisualFixes,
  onOpenSettings,
}: ScriptGeneratorPanelProps) {
  const progressText = getProgressLabel(progress);

  return (
    <section
      id="naskah"
      aria-label="Naskah cerita"
      className="scroll-mt-20 rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="text-base font-semibold text-[#f3f4f6]">Naskah</h2>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            {usingBrowserKey ? 'API key browser aktif' : 'Terhubung otomatis lewat server'} · {providerLabel} · {modelLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          disabled={isGenerating}
          className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          Pengaturan
        </button>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="script-naskah-input" className="sr-only">
          Naskah
        </label>
        <textarea
          id="script-naskah-input"
          data-testid="naskah-input"
          value={scriptText}
          onChange={(e) => onChangeScript(e.target.value)}
          disabled={isGenerating || disabled}
          rows={5}
          placeholder="Tulis alur cerita, suasana, dialog, dan gaya visual yang diinginkan. Contoh: Suasana senja siluet di tepi sawah. Pak Karso dan Sari melihat kunang-kunang bermunculan sambil bercakap tentang panen besok..."
          className="w-full rounded-lg bg-[#111317] border border-[#2c323b] px-3.5 py-3 text-sm leading-relaxed text-[#e5e7eb] placeholder:text-[#5c6470] resize-y focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 disabled:opacity-60 transition-colors"
        />
        <p className="text-[11px] text-[#8b949e]">
          {activeSkillName
            ? `Mode skill "${activeSkillName}": AI menerima SKILL.md, contoh.json, dan naskah → validasi dasar JSON & shots.`
            : 'Alur otomatis: rencana adegan → JSON → validasi → cek gambar per adegan (maks 2 putaran) → siap diedit atau render.'}
        </p>
      </div>

      {isGenerating && (
        <div
          role="status"
          data-testid="naskah-progress"
          className="rounded-lg bg-[#1f2329] border border-[#2c323b] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#e5e7eb]"
        >
          <Loader2 className="w-4 h-4 text-[#ffd23f] animate-spin shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-medium">{progressText}</p>
            {progress?.lastError && (
              <p className="text-[11px] text-[#fca5a5] truncate">
                Error sebelumnya ({progress.lastError.location}): {progress.lastError.message}
              </p>
            )}
          </div>
        </div>
      )}

      {!isGenerating && errorMessage && (
        <div
          role="alert"
          data-testid="naskah-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-4 py-3 space-y-2 text-[#fecaca]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs leading-relaxed text-[#fee2e2]">{errorMessage}</p>
              {errorShowSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ffd23f] hover:text-[#ffe073] underline underline-offset-2 cursor-pointer"
                >
                  Buka Pengaturan
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {!isGenerating && !errorMessage && successMessage && (
        <div
          role="status"
          data-testid="naskah-success"
          className="rounded-lg bg-[#14251b] border border-[#245938] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#bbf7d0]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {!isGenerating && fallbackNote && (
        <div
          role="status"
          data-testid="naskah-fallback-note"
          className="rounded-lg bg-[#251f13] border border-[#614a1e] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#fde68a]"
        >
          <Info className="w-4 h-4 text-[#facc15] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{fallbackNote}</span>
        </div>
      )}

      {!isGenerating && (visualReviewSummary || visualReviewChanges.length > 0 || visualReviewSkippedReason) && (
        <div
          data-testid="naskah-review-card"
          className="rounded-lg bg-[#131820] border border-[#2c3440] px-4 py-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 text-[#ffd23f] shrink-0" aria-hidden="true" />
              <p className="text-xs font-semibold text-[#f3f4f6]">
                Hasil pemeriksaan visual{visualReviewRounds > 0 ? ` (${visualReviewRounds} putaran)` : ''}
              </p>
            </div>
            {canRevertVisualFixes && (
              <button
                type="button"
                data-testid="btn-revert-visual"
                onClick={onRevertVisualFixes}
                disabled={disabled}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1f242d] border border-[#353d4a] text-[11px] font-semibold text-[#e5e7eb] hover:bg-[#2a313c] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Batalkan perbaikan
              </button>
            )}
          </div>

          {visualReviewSummary && (
            <p className="text-xs text-[#cbd5e1] leading-relaxed">{visualReviewSummary}</p>
          )}

          {visualReviewChanges.length > 0 && (
            <ul className="space-y-1.5 text-[11px] text-[#cbd5e1] list-disc pl-4">
              {visualReviewChanges.map((item, idx) => (
                <li key={`${item.round}-${item.shot}-${idx}`} className="leading-relaxed">
                  <span className="font-semibold text-[#fde68a]">
                    Putaran {item.round} · Adegan {item.shot} ({item.masalah}):
                  </span>{' '}
                  {item.tindakan}
                </li>
              ))}
            </ul>
          )}

          {visualReviewSkippedReason && (
            <p className="text-[11px] text-[#9aa3ad] leading-relaxed">
              {visualReviewSkippedReason}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {!isGenerating ? (
          <button
            type="button"
            data-testid="btn-buat-video"
            onClick={onGenerate}
            disabled={disabled}
            className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#ffd23f] text-[#1c1408] text-sm font-semibold hover:bg-[#ffdc66] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-4 h-4" aria-hidden="true" />
            Buat video
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1f2329] border border-[#3a414c] text-xs font-semibold text-[#e5e7eb] hover:bg-[#2a3039] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
            Batal
          </button>
        )}
      </div>
    </section>
  );
}
