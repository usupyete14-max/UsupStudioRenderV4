import { Monitor, Smartphone } from 'lucide-react';
import type { StudioUiMode } from '../utils/projectStorage';

interface ModeSelectorScreenProps {
  onSelectMode: (mode: StudioUiMode) => void;
}

export function ModeSelectorScreen({ onSelectMode }: ModeSelectorScreenProps) {
  return (
    <main
      data-testid="mode-selector-screen"
      aria-label="Pilih mode tampilan UsupStudioRendering"
      className="min-h-dvh w-full bg-[#111315] text-[#f3f4f6] flex flex-col items-center justify-center px-5 py-10"
    >
      <div className="w-full max-w-xl space-y-8 text-center">
        <div className="space-y-2.5">
          <p
            className="text-sm font-extrabold tracking-wide text-[#ffd23f]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            UsupStudioRendering
          </p>
          <h1
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#f3f4f6]"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Pilih tampilan kerja Anda
          </h1>
          <p className="text-sm text-[#9aa3ad] leading-relaxed">
            Pilihan disimpan otomatis dan bisa diganti kapan saja lewat tombol kecil di bagian atas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            data-testid="btn-choose-mode-hp"
            onClick={() => onSelectMode('mobile')}
            className="group min-h-[140px] rounded-xl bg-[#181b20] border border-[#2c323b] hover:border-[#ffd23f] hover:bg-[#1e2228] p-6 flex flex-col items-center justify-center gap-3 text-center transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#ffd23f]"
          >
            <span className="flex items-center justify-center w-12 h-12 rounded-xl bg-[#2a2414] text-[#ffd23f]">
              <Smartphone className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className="space-y-1">
              <span className="block text-base font-bold text-[#f3f4f6]">Mode HP</span>
              <span className="block text-xs text-[#9aa3ad] leading-relaxed">
                Satu kolom, tab bawah Prompt, Naskah, Pratinjau, Proyek.
              </span>
            </span>
          </button>

          <button
            type="button"
            data-testid="btn-choose-mode-desktop"
            onClick={() => onSelectMode('desktop')}
            className="group min-h-[140px] rounded-xl bg-[#181b20] border border-[#2c323b] hover:border-[#ffd23f] hover:bg-[#1e2228] p-6 flex flex-col items-center justify-center gap-3 text-center transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#ffd23f]"
          >
            <span className="flex items-center justify-center w-12 h-12 rounded-xl bg-[#2a2414] text-[#ffd23f]">
              <Monitor className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className="space-y-1">
              <span className="block text-base font-bold text-[#f3f4f6]">Mode Desktop</span>
              <span className="block text-xs text-[#9aa3ad] leading-relaxed">
                Kiri proyek &amp; part, tengah editor, kanan pratinjau tetap terlihat.
              </span>
            </span>
          </button>
        </div>

        <p className="text-xs text-[#6f7885]">
          Dikembangkan oleh <span className="font-semibold text-[#cbd5e1]">Usupdev</span>
        </p>
      </div>
    </main>
  );
}
