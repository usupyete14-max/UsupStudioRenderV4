import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Circle,
  Download,
  Eye,
  Film,
  Info,
  Loader2,
  RotateCcw,
  Settings,
  Square,
  Wand2,
} from 'lucide-react';
import {
  createInitialAutoSteps,
  type AutoReviewChange,
  type AutoStepState,
  type AutoStudyResult,
} from '../utils/autoMode';
import type { SkillPackage } from '../utils/skillPackage';

interface AutoModePanelProps {
  scriptText: string;
  providerLabel: string;
  modelLabel: string;
  usingBrowserKey?: boolean;
  savedSkills: SkillPackage[];
  currentGeneratedSkill: SkillPackage | null;
  reuseSkillId: string;
  isCurrentSkillSaved: boolean;
  isRunning: boolean;
  isRevising: boolean;
  steps: AutoStepState[];
  statusMessage: string | null;
  errorMessage: string | null;
  errorShowSettings: boolean;
  successMessage: string | null;
  fallbackNote: string | null;
  studyResult: AutoStudyResult | null;
  reviewRounds: number;
  reviewSummary: string | null;
  reviewChanges: AutoReviewChange[];
  reviewSkippedReason: string | null;
  revisionText: string;
  revisionSummary: string | null;
  canUndoRevision: boolean;
  canRenderMp4: boolean;
  isRendering: boolean;
  disabled: boolean;
  onChangeScript: (val: string) => void;
  onChangeReuseSkillId: (skillId: string) => void;
  onStart: () => void;
  onCancel: () => void;
  onChangeRevisionText: (val: string) => void;
  onSubmitRevision: () => void;
  onUndoRevision: () => void;
  onSaveSkill: () => void;
  onDownloadSkillZip: () => void;
  onStartPart2: () => void;
  onRenderMp4: () => void;
  onOpenSettings: () => void;
}

function StepStatusIcon({ status }: { status: AutoStepState['status'] }) {
  switch (status) {
    case 'done':
      return <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" aria-hidden="true" />;
    case 'active':
      return <Loader2 className="w-4 h-4 text-[#ffd23f] animate-spin shrink-0 mt-0.5" aria-hidden="true" />;
    case 'error':
      return <AlertCircle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />;
    case 'skipped':
      return <ArrowRight className="w-4 h-4 text-[#cbd5e1] shrink-0 mt-0.5" aria-hidden="true" />;
    default:
      return <Circle className="w-4 h-4 text-[#4b5563] shrink-0 mt-0.5" aria-hidden="true" />;
  }
}

function getStepStatusLabel(status: AutoStepState['status']): string {
  switch (status) {
    case 'done':
      return 'Selesai';
    case 'active':
      return 'Berjalan';
    case 'error':
      return 'Gagal';
    case 'skipped':
      return 'Dilewati';
    default:
      return 'Menunggu';
  }
}

export function AutoModePanel({
  scriptText,
  providerLabel,
  modelLabel,
  usingBrowserKey = false,
  savedSkills,
  currentGeneratedSkill,
  reuseSkillId,
  isCurrentSkillSaved,
  isRunning,
  isRevising,
  steps,
  statusMessage,
  errorMessage,
  errorShowSettings,
  successMessage,
  fallbackNote,
  studyResult,
  reviewRounds,
  reviewSummary,
  reviewChanges,
  reviewSkippedReason,
  revisionText,
  revisionSummary,
  canUndoRevision,
  canRenderMp4,
  isRendering,
  disabled,
  onChangeScript,
  onChangeReuseSkillId,
  onStart,
  onCancel,
  onChangeRevisionText,
  onSubmitRevision,
  onUndoRevision,
  onSaveSkill,
  onDownloadSkillZip,
  onStartPart2,
  onRenderMp4,
  onOpenSettings,
}: AutoModePanelProps) {
  const displaySteps =
    steps.length > 0 ? steps : createInitialAutoSteps(Boolean(reuseSkillId));

  // Include unsaved generated skill in the selector when reusing it for Bagian 2
  const selectableSkills: SkillPackage[] = [...savedSkills];
  if (
    currentGeneratedSkill &&
    !selectableSkills.some((s) => s.id === currentGeneratedSkill.id)
  ) {
    selectableSkills.unshift(currentGeneratedSkill);
  }

  const busy = isRunning || isRevising || isRendering || disabled;

  return (
    <section
      id="otomatis"
      aria-label="Mode Otomatis"
      className="scroll-mt-20 rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="text-base font-semibold text-[#f3f4f6]">Mode Otomatis</h2>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            Tempel naskah lalu tekan Buat video.{' '}
            {usingBrowserKey ? 'API key browser aktif' : 'Lewat server'} · {providerLabel} · {modelLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          disabled={isRunning || isRevising}
          className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          Pengaturan
        </button>
      </div>

      {/* Script input */}
      <div className="space-y-2">
        <label htmlFor="auto-naskah-input" className="block text-xs font-semibold text-[#e5e7eb]">
          Naskah cerita
        </label>
        <textarea
          id="auto-naskah-input"
          data-testid="auto-naskah-input"
          value={scriptText}
          onChange={(e) => onChangeScript(e.target.value)}
          disabled={busy}
          rows={6}
          placeholder={
            reuseSkillId
              ? 'Tempel naskah Bagian 2 di sini. Tokoh dan tempat akan memakai ulang skill yang Anda pilih agar tetap konsisten...'
              : 'Tempel naskah lengkap di sini. Contoh: Malam hujan rintik di stasiun tua. Ardi berjaket kuning memegang koper merah menunggu kereta terakhir. Tiba-tiba lampu peron berkedip dan Nisa datang membawa payung biru...'
          }
          className="w-full rounded-lg bg-[#111317] border border-[#2c323b] px-3.5 py-3 text-sm leading-relaxed text-[#e5e7eb] placeholder:text-[#5c6470] resize-y focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 disabled:opacity-60 transition-colors"
        />
      </div>

      {/* Bagian 2 skill reuse selector */}
      <div className="space-y-1.5">
        <label
          htmlFor="auto-reuse-skill-select"
          className="block text-xs font-medium text-[#d1d5db]"
        >
          Skill visual (untuk Bagian 2 / konsistensi)
        </label>
        <select
          id="auto-reuse-skill-select"
          data-testid="auto-reuse-skill-select"
          value={reuseSkillId}
          onChange={(e) => onChangeReuseSkillId(e.target.value)}
          disabled={busy}
          className="w-full min-h-[42px] rounded-lg bg-[#111317] border border-[#2c323b] px-3 py-2 text-xs text-[#e5e7eb] focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 disabled:opacity-60 cursor-pointer"
        >
          <option value="">Buat skill baru khusus naskah ini (dari contoh &quot;bebas&quot;)</option>
          {selectableSkills.map((skill) => {
            const isUnsaved = !savedSkills.some((s) => s.id === skill.id);
            return (
              <option key={skill.id} value={skill.id}>
                Pakai ulang: {skill.name}
                {isUnsaved ? ' (sesi ini)' : ' (tersimpan)'}
              </option>
            );
          })}
        </select>
        {reuseSkillId && (
          <p className="text-[11px] text-[#fde68a]">
            Tahap 2 dilewati — memakai ulang skill yang sama agar tokoh, pakaian, dan tempat konsisten di Bagian 2.
          </p>
        )}
      </div>

      {/* Primary action */}
      <div className="flex flex-wrap items-center gap-2.5">
        {!isRunning ? (
          <button
            type="button"
            data-testid="btn-auto-buat-video"
            onClick={onStart}
            disabled={isRevising || isRendering || disabled}
            className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#ffd23f] text-[#1c1408] text-sm font-semibold hover:bg-[#ffdc66] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-4 h-4" aria-hidden="true" />
            Buat video
          </button>
        ) : (
          <button
            type="button"
            data-testid="btn-auto-cancel"
            onClick={onCancel}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1f2329] border border-[#3a414c] text-xs font-semibold text-[#e5e7eb] hover:bg-[#2a3039] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
            Batal
          </button>
        )}

        {isRunning && statusMessage && (
          <span
            role="status"
            data-testid="auto-status-message"
            className="text-xs text-[#d1d5db] leading-snug"
          >
            {statusMessage}
          </span>
        )}
      </div>

      {/* 5-step progress list */}
      <ol
        data-testid="auto-steps-list"
        aria-label="Progres 5 tahap mode Otomatis"
        className="divide-y divide-[#242930] border-t border-b border-[#242930]"
      >
        {displaySteps.map((step) => {
          const isError = step.status === 'error';
          const isActive = step.status === 'active';
          const isDone = step.status === 'done';
          return (
            <li
              key={step.key}
              data-testid={`auto-step-${step.key}`}
              data-status={step.status}
              className={`py-2.5 flex items-start justify-between gap-3 ${
                isActive ? 'text-[#f3f4f6]' : isDone ? 'text-[#e5e7eb]' : 'text-[#9aa3ad]'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <StepStatusIcon status={step.status} />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold leading-snug">
                    <span className="tabular-nums">{step.number}.</span> {step.label}
                  </p>
                  {step.detail && (
                    <p
                      className={`text-[11px] leading-relaxed break-words ${
                        isError ? 'text-[#fca5a5]' : 'text-[#8b949e]'
                      }`}
                    >
                      {step.detail}
                    </p>
                  )}
                </div>
              </div>
              <span
                className={`text-[11px] font-medium shrink-0 whitespace-nowrap ${
                  isDone
                    ? 'text-[#4ade80]'
                    : isActive
                      ? 'text-[#ffd23f]'
                      : isError
                        ? 'text-[#f87171]'
                        : 'text-[#8b949e]'
                }`}
              >
                {getStepStatusLabel(step.status)}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Error alert */}
      {!isRunning && errorMessage && (
        <div
          role="alert"
          data-testid="auto-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-4 py-3 flex items-start gap-2.5 text-[#fecaca]"
        >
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
      )}

      {/* Success alert */}
      {!isRunning && !errorMessage && successMessage && (
        <div
          role="status"
          data-testid="auto-success"
          className="rounded-lg bg-[#14251b] border border-[#245938] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#bbf7d0]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Fallback note */}
      {!isRunning && fallbackNote && (
        <div
          role="status"
          className="rounded-lg bg-[#251f13] border border-[#614a1e] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#fde68a]"
        >
          <Info className="w-4 h-4 text-[#facc15] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{fallbackNote}</span>
        </div>
      )}

      {/* Stage 1 study summary */}
      {studyResult && (
        <details
          data-testid="auto-study-summary"
          className="group border-t border-[#242930] pt-4 space-y-3"
          open
        >
          <summary className="cursor-pointer select-none flex items-center justify-between gap-2 text-xs font-semibold text-[#f3f4f6] list-none">
            <span>Hasil studi naskah · {studyResult.judul}</span>
            <span className="text-[11px] font-normal text-[#9aa3ad] tabular-nums">
              {studyResult.tokoh.length} tokoh · {studyResult.tempat.length} tempat · {studyResult.benda.length} benda
            </span>
          </summary>

          <div className="pt-2 space-y-3 text-xs text-[#cbd5e1]">
            <div className="space-y-1">
              <p className="text-[#9aa3ad] leading-relaxed">{studyResult.ringkasan}</p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#9aa3ad]">
                <span>Suasana: {studyResult.suasana}</span>
                <span aria-hidden="true">·</span>
                <span>Gaya: {studyResult.gaya_visual.nama}</span>
                {studyResult.gaya_visual.palet.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1" aria-label="Palet warna">
                      {studyResult.gaya_visual.palet.slice(0, 6).map((hex, i) => (
                        <span
                          key={`${hex}-${i}`}
                          title={hex}
                          className="inline-block w-3 h-3 rounded-sm border border-white/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                  </>
                )}
              </div>
            </div>

            {studyResult.tokoh.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-[#e5e7eb]">Tokoh &amp; ciri tetap</p>
                <ul className="space-y-1 text-[11px] text-[#cbd5e1]">
                  {studyResult.tokoh.map((t) => (
                    <li key={t.id} className="leading-relaxed">
                      <span className="font-semibold text-[#f3f4f6]">{t.nama}</span>{' '}
                      <span className="text-[#9aa3ad]">— {t.ciri_tetap}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {studyResult.tempat.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-[#e5e7eb]">Tempat</p>
                <ul className="space-y-1 text-[11px] text-[#cbd5e1]">
                  {studyResult.tempat.map((loc) => (
                    <li key={loc.id} className="leading-relaxed">
                      <span className="font-semibold text-[#f3f4f6]">{loc.nama}</span>{' '}
                      <span className="text-[#9aa3ad]">— {loc.deskripsi}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {studyResult.benda.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-[#e5e7eb]">Benda penting</p>
                <ul className="space-y-1 text-[11px] text-[#cbd5e1]">
                  {studyResult.benda.map((b) => (
                    <li key={b.id} className="leading-relaxed">
                      <span className="font-semibold text-[#f3f4f6]">{b.nama}</span>{' '}
                      <span className="text-[#9aa3ad]">— {b.deskripsi}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </details>
      )}

      {/* Stage 4 QA summary */}
      {!isRunning && (reviewSummary || reviewChanges.length > 0 || reviewSkippedReason) && (
        <div
          data-testid="auto-review-summary"
          className="border-t border-[#242930] pt-4 space-y-2"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#f3f4f6]">
            <Eye className="w-4 h-4 text-[#ffd23f] shrink-0" aria-hidden="true" />
            <span>
              Pemeriksaan visual sandbox
              {reviewRounds > 0 ? ` · ${reviewRounds} putaran` : ''}
            </span>
          </div>
          {reviewSummary && (
            <p className="text-xs text-[#cbd5e1] leading-relaxed">{reviewSummary}</p>
          )}
          {reviewChanges.length > 0 && (
            <ul className="space-y-1 text-[11px] text-[#cbd5e1] list-disc pl-4">
              {reviewChanges.map((ch, idx) => (
                <li key={`${ch.round}-${ch.shot}-${idx}`} className="leading-relaxed">
                  <span className="font-semibold text-[#fde68a]">
                    Putaran {ch.round} · Adegan {ch.shot} ({ch.masalah}):
                  </span>{' '}
                  {ch.tindakan}
                </li>
              ))}
            </ul>
          )}
          {reviewSkippedReason && (
            <p className="text-[11px] text-[#8b949e] leading-relaxed">{reviewSkippedReason}</p>
          )}
        </div>
      )}

      {/* Stage 5: Natural-language revision, save skill, download zip, Bagian 2, Render MP4 */}
      {currentGeneratedSkill && !isRunning && (
        <div
          data-testid="auto-stage5-actions"
          className="border-t border-[#242930] pt-4 space-y-4"
        >
          <div className="space-y-2">
            <label
              htmlFor="auto-revision-input"
              className="block text-xs font-semibold text-[#f3f4f6]"
            >
              Minta revisi dengan kalimat biasa
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="auto-revision-input"
                data-testid="auto-revision-input"
                type="text"
                value={revisionText}
                onChange={(e) => onChangeRevisionText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isRevising && revisionText.trim()) {
                    e.preventDefault();
                    onSubmitRevision();
                  }
                }}
                disabled={isRevising || isRendering}
                placeholder="Contoh: Buat jaket Ardi biru laut, tambah hujan di adegan 2, perlambat adegan akhir"
                className="flex-1 min-h-[42px] rounded-lg bg-[#111317] border border-[#2c323b] px-3 py-2 text-xs text-[#e5e7eb] placeholder:text-[#5c6470] focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 disabled:opacity-60"
              />
              <button
                type="button"
                data-testid="btn-auto-revise"
                onClick={onSubmitRevision}
                disabled={isRevising || isRendering || !revisionText.trim()}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1f2329] border border-[#3a414c] text-xs font-semibold text-[#f3f4f6] hover:bg-[#2a3039] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isRevising ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Merevisi...
                  </>
                ) : (
                  'Terapkan Revisi'
                )}
              </button>
            </div>

            {(revisionSummary || canUndoRevision) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#cbd5e1]">
                <span data-testid="auto-revision-summary">{revisionSummary}</span>
                {canUndoRevision && (
                  <button
                    type="button"
                    data-testid="btn-auto-undo-revision"
                    onClick={onUndoRevision}
                    disabled={isRevising || isRendering}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#ffd23f] hover:text-[#ffe073] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Batalkan revisi
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="btn-auto-save-skill"
              onClick={onSaveSkill}
              disabled={isRevising || isRendering || isCurrentSkillSaved}
              className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-55 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isCurrentSkillSaved ? (
                <>
                  <BookmarkCheck className="w-3.5 h-3.5 text-[#4ade80]" aria-hidden="true" />
                  Skill Tersimpan
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Simpan Skill
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="btn-auto-download-zip"
              onClick={onDownloadSkillZip}
              disabled={isRevising || isRendering}
              className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Unduh .zip
            </button>

            <button
              type="button"
              data-testid="btn-auto-part2"
              onClick={onStartPart2}
              disabled={isRevising || isRendering}
              className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Lanjut Bagian 2
            </button>

            <button
              type="button"
              data-testid="btn-auto-render-mp4"
              onClick={onRenderMp4}
              disabled={isRevising || isRendering || !canRenderMp4}
              className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#ffd23f] text-[#1c1408] text-xs font-semibold hover:bg-[#ffdc66] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              Render MP4
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
