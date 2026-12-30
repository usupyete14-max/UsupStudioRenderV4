import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Info,
  Loader2,
  Mic,
  RefreshCw,
} from 'lucide-react';
import {
  countWordsWithoutTags,
  estimateVoDurationSeconds,
  extractAudioTags,
  VO_MODE_OPTIONS,
  VO_STYLE_OPTIONS,
  type VoDeliveryMode,
  type VoSegment,
  type VoStylePreset,
} from '../utils/voScript';

interface VoScriptPanelProps {
  voText: string;
  voiceSuggestion: string | null;
  segments: VoSegment[];
  voiceStyle: VoStylePreset;
  voMode: VoDeliveryMode;
  isGenerating: boolean;
  errorMessage: string | null;
  errorShowSettings?: boolean;
  successMessage: string | null;
  fallbackNote: string | null;
  hasMainScript: boolean;
  disabled?: boolean;
  onChangeVoText: (val: string) => void;
  onChangeVoiceStyle: (val: VoStylePreset) => void;
  onChangeVoMode: (val: VoDeliveryMode) => void;
  onGenerate: () => void;
  onOpenSettings?: () => void;
}

export function VoScriptPanel({
  voText,
  voiceSuggestion,
  segments,
  voiceStyle,
  voMode,
  isGenerating,
  errorMessage,
  errorShowSettings = false,
  successMessage,
  fallbackNote,
  hasMainScript,
  disabled = false,
  onChangeVoText,
  onChangeVoiceStyle,
  onChangeVoMode,
  onGenerate,
  onOpenSettings,
}: VoScriptPanelProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const stats = useMemo(() => {
    const trimmed = voText.trim();
    if (!trimmed) {
      return { words: 0, chars: 0, seconds: 0, tags: [] as string[] };
    }
    return {
      words: countWordsWithoutTags(trimmed),
      chars: trimmed.length,
      seconds: estimateVoDurationSeconds(trimmed),
      tags: extractAudioTags(trimmed),
    };
  }, [voText]);

  const handleCopy = async () => {
    if (!voText.trim()) return;
    try {
      await navigator.clipboard.writeText(voText);
    } catch {
      // Fallback for restricted iframe contexts without async Clipboard API
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.select();
        try {
          document.execCommand('copy');
        } catch {
          // ignore
        }
        el.setSelectionRange(0, 0);
        el.blur();
      }
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadTxt = () => {
    if (!voText.trim()) return;
    const blob = new Blob([voText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'script-vo-elevenlabs-v4.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const busy = isGenerating || disabled;

  return (
    <section
      id="vo-script"
      data-testid="vo-script-panel"
      aria-label="Script VO ElevenLabs v4"
      className="scroll-mt-20 rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex-1 space-y-1 min-w-0">
          <h2 className="text-base font-semibold text-[#f3f4f6] inline-flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#ffd23f] shrink-0" aria-hidden="true" />
            Script VO (ElevenLabs v4)
          </h2>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            Otomatis mengikuti naskah utama lengkap dengan audio tag <code className="text-[#cbd5e1]">[...]</code> siap tempel ke ElevenLabs v4 (tanpa SSML).
          </p>
        </div>

        <button
          type="button"
          data-testid="btn-generate-vo"
          onClick={onGenerate}
          disabled={busy || !hasMainScript}
          className="self-start min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#3a414c] text-xs font-semibold text-[#f3f4f6] hover:bg-[#2a3039] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ffd23f]" aria-hidden="true" />
              Menyusun VO...
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              {voText.trim() ? 'Buat Ulang VO' : 'Buat VO Otomatis'}
            </>
          )}
        </button>
      </div>

      {/* Style & Format selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor="vo-style-select" className="block text-[11px] font-medium text-[#d1d5db]">
            Gaya suara
          </label>
          <select
            id="vo-style-select"
            data-testid="vo-style-select"
            value={voiceStyle}
            onChange={(e) => onChangeVoiceStyle(e.target.value as VoStylePreset)}
            disabled={busy}
            className="w-full min-h-[40px] rounded-lg bg-[#111317] border border-[#2c323b] px-3 py-2 text-xs text-[#e5e7eb] focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 disabled:opacity-60 cursor-pointer"
          >
            {VO_STYLE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="vo-mode-select" className="block text-[11px] font-medium text-[#d1d5db]">
            Format penyampaian
          </label>
          <select
            id="vo-mode-select"
            data-testid="vo-mode-select"
            value={voMode}
            onChange={(e) => onChangeVoMode(e.target.value as VoDeliveryMode)}
            disabled={busy}
            className="w-full min-h-[40px] rounded-lg bg-[#111317] border border-[#2c323b] px-3 py-2 text-xs text-[#e5e7eb] focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 disabled:opacity-60 cursor-pointer"
          >
            {VO_MODE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main ready-to-paste VO textarea */}
      <div className="space-y-1.5">
        <label htmlFor="vo-script-input" className="block text-xs font-semibold text-[#e5e7eb]">
          Teks siap tempel ke ElevenLabs v4
        </label>
        <textarea
          ref={textareaRef}
          id="vo-script-input"
          data-testid="vo-script-input"
          value={voText}
          onChange={(e) => onChangeVoText(e.target.value)}
          disabled={isGenerating}
          rows={6}
          placeholder="Otomatis terisi saat Anda menekan Buat video di Mode Otomatis, atau klik Buat VO Otomatis. Contoh: [softly] Malam turun di stasiun tua... [short pause] Ardi menatap jam tangannya."
          className="w-full rounded-lg bg-[#111317] border border-[#2c323b] px-3.5 py-3 text-sm leading-relaxed text-[#e5e7eb] placeholder:text-[#5c6470] resize-y focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 disabled:opacity-60 transition-colors"
        />

        {(stats.words > 0 || voiceSuggestion) && (
          <p className="text-[11px] text-[#9aa3ad] leading-relaxed tabular-nums">
            {stats.words > 0 && (
              <>
                {stats.words} kata · {stats.chars} karakter · estimasi ~{stats.seconds.toFixed(1)} dtk
                {stats.tags.length > 0 && ` · ${stats.tags.length} audio tag`}
              </>
            )}
            {stats.words > 0 && voiceSuggestion ? ' · ' : ''}
            {voiceSuggestion && (
              <span className="text-[#cbd5e1]">Saran suara: {voiceSuggestion}</span>
            )}
          </p>
        )}
      </div>

      {/* Live status messages */}
      {isGenerating && (
        <div
          role="status"
          data-testid="vo-loading-status"
          className="flex items-center gap-2 text-xs text-[#fde68a]"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          <span>AI sedang menyusun script VO ElevenLabs v4 dari naskah utama...</span>
        </div>
      )}

      {!isGenerating && errorMessage && (
        <div
          role="alert"
          data-testid="vo-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#fecaca]"
        >
          <AlertCircle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="leading-relaxed text-[#fee2e2]">{errorMessage}</p>
            {errorShowSettings && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-xs font-semibold text-[#ffd23f] hover:text-[#ffe073] underline underline-offset-2 cursor-pointer"
              >
                Buka Pengaturan
              </button>
            )}
          </div>
        </div>
      )}

      {!isGenerating && !errorMessage && successMessage && (
        <div
          role="status"
          data-testid="vo-success"
          className="rounded-lg bg-[#14251b] border border-[#245938] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#bbf7d0]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {!isGenerating && fallbackNote && (
        <div
          role="status"
          className="rounded-lg bg-[#251f13] border border-[#614a1e] px-3.5 py-2 flex items-start gap-2 text-xs text-[#fde68a]"
        >
          <Info className="w-4 h-4 text-[#facc15] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{fallbackNote}</span>
        </div>
      )}

      {/* Copy & Download actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="btn-copy-vo"
          onClick={() => void handleCopy()}
          disabled={!voText.trim() || isGenerating}
          className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#ffd23f] text-[#1c1408] text-xs font-semibold hover:bg-[#ffdc66] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Tersalin!
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              Salin Script VO
            </>
          )}
        </button>

        <button
          type="button"
          data-testid="btn-download-vo"
          onClick={handleDownloadTxt}
          disabled={!voText.trim() || isGenerating}
          className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Unduh .txt
        </button>
      </div>

      {/* Optional per-scene VO breakdown */}
      {segments.length > 0 && (
        <details
          data-testid="vo-segments-details"
          className="border-t border-[#242930] pt-3 space-y-2"
        >
          <summary className="cursor-pointer select-none flex items-center justify-between gap-2 text-xs font-semibold text-[#d1d5db] list-none">
            <span>Rincian VO per adegan</span>
            <span className="text-[11px] font-normal text-[#9aa3ad] tabular-nums">
              {segments.length} segmen
            </span>
          </summary>
          <ol className="pt-1 space-y-2 text-xs">
            {segments.map((seg, idx) => (
              <li
                key={`${seg.adegan}-${idx}`}
                className="flex items-start justify-between gap-3 border-b border-[#22272e] pb-2 last:border-b-0 last:pb-0"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold text-[#fde68a]">
                    Adegan {seg.adegan}
                  </p>
                  <p className="text-xs text-[#cbd5e1] leading-relaxed">{seg.teksVo}</p>
                </div>
                {seg.durasi !== null && (
                  <span className="text-[11px] text-[#8b949e] tabular-nums whitespace-nowrap shrink-0">
                    {seg.durasi.toFixed(1)} dtk
                  </span>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
