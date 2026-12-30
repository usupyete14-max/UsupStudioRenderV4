import { useEffect } from 'react';
import { Wrench, X } from 'lucide-react';

interface DevNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DevNoticeModal({ isOpen, onClose }: DevNoticeModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="dev-notice-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dev-notice-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-[#181b20] border border-[#2c323b] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-[#2a2414] border border-[#4d3f1a] text-[#ffd23f] shrink-0">
              <Wrench className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p
                className="text-xs font-extrabold tracking-wide text-[#ffd23f] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                UsupStudioRendering
              </p>
              <h2
                id="dev-notice-title"
                className="text-base font-bold text-[#f3f4f6] leading-snug"
              >
                Pemberitahuan Pengembangan
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemberitahuan"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#9aa3ad] hover:text-[#f3f4f6] hover:bg-[#232830] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 pb-5 space-y-4">
          <p className="text-sm text-[#d1d5db] leading-relaxed">
            Mesin ini masih dalam pengembangan. Beberapa fitur mungkin masih disempurnakan atau dapat berubah sewaktu-waktu.
          </p>

          <div className="rounded-lg bg-[#12151a] border border-[#262b31] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[#9aa3ad]">Pengembang</span>
            <span className="text-xs font-bold text-[#f3f4f6] tracking-wide">
              Usupdev
            </span>
          </div>

          <button
            type="button"
            data-testid="btn-close-dev-notice"
            onClick={onClose}
            className="w-full min-h-[44px] inline-flex items-center justify-center rounded-lg bg-[#ffd23f] hover:bg-[#ffe066] text-[#1a1308] text-sm font-bold transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#ffd23f]/60"
          >
            Mengerti, lanjutkan
          </button>
        </div>
      </div>
    </div>
  );
}
