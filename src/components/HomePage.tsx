import {
  ArrowRight,
  Cpu,
  Film,
  FolderOpen,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { StudioProject } from '../utils/projectStorage';

interface HomePageProps {
  projects: StudioProject[];
  activeProjectId: string | null;
  activeEngineName: string;
  installedEngineCount: number;
  installedSkillCount: number;
  hasNarratorAudio: boolean;
  sfxCount: number;
  onOpenStudio: () => void;
  onOpenTimeline: () => void;
  onOpenRender: () => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
}

function formatUpdatedDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return 'Baru saja';
  }
}

export function HomePage({
  projects,
  activeProjectId,
  activeEngineName,
  installedEngineCount,
  installedSkillCount,
  hasNarratorAudio,
  sfxCount,
  onOpenStudio,
  onOpenTimeline,
  onOpenRender,
  onSelectProject,
  onCreateProject,
}: HomePageProps) {
  const recentProjects = [...projects]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 6);

  const audioSummary = hasNarratorAudio
    ? sfxCount > 0
      ? `Narator aktif · ${sfxCount} SFX`
      : 'Narator aktif'
    : sfxCount > 0
      ? `${sfxCount} SFX siap disusun`
      : 'Belum ada audio';

  return (
    <div
      data-testid="home-page"
      className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 xl:px-8 py-10 sm:py-14 space-y-14"
    >
      {/* Hero section */}
      <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] gap-10 lg:gap-12 items-end pb-12 border-b border-[#23272e]">
        <div className="space-y-6">
          <p className="text-xs font-medium tracking-wide text-[#ffd23f]">
            UsupStudioRendering · Dikembangkan oleh Usupdev
          </p>
          <h1
            className="text-3xl sm:text-4xl lg:text-[2.85rem] font-extrabold tracking-tight text-[#f3f4f6] leading-[1.12]"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Produksi video vertikal 9:16 dan susun audio dalam satu ruang kerja.
          </h1>
          <p className="text-sm sm:text-base text-[#9aa3ad] leading-relaxed max-w-[60ch]">
            Tulis atau olah naskah menjadi adegan visual, rapikan posisi suara narator beserta efek
            suara di halaman Timeline, lalu ekspor langsung ke MP4 dari browser Anda.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-testid="home-open-studio"
              onClick={onOpenStudio}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#ffd23f] text-[#1c1408] text-sm font-semibold hover:bg-[#ffdc66] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Buka Studio</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="home-open-timeline"
              onClick={onOpenTimeline}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1c2026] border border-[#2c323b] text-[#e5e7eb] text-sm font-semibold hover:bg-[#262b33] hover:border-[#3e4652] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#ffd23f]" aria-hidden="true" />
              <span>Buka Timeline Audio</span>
            </button>
          </div>
        </div>

        {/* Quiet live studio overview */}
        <dl className="rounded-xl bg-[#181b20] border border-[#262b31] divide-y divide-[#23272e]">
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <dt className="text-xs text-[#9aa3ad]">Mesin aktif</dt>
            <dd className="text-sm font-semibold text-[#f3f4f6] text-right truncate max-w-[240px]">
              {activeEngineName}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <dt className="text-xs text-[#9aa3ad]">Proyek tersimpan</dt>
            <dd className="text-sm font-mono tabular-nums font-semibold text-[#f3f4f6]">
              {projects.length} proyek
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <dt className="text-xs text-[#9aa3ad]">Paket & skill</dt>
            <dd className="text-sm font-mono tabular-nums font-semibold text-[#f3f4f6]">
              {installedEngineCount} mesin · {installedSkillCount} skill
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <dt className="text-xs text-[#9aa3ad]">Audio sesi ini</dt>
            <dd className="text-sm font-semibold text-[#e5e7eb] text-right">{audioSummary}</dd>
          </div>
        </dl>
      </section>

      {/* Workflow entry points */}
      <section aria-labelledby="home-workflow-heading" className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <h2
            id="home-workflow-heading"
            className="text-lg sm:text-xl font-bold text-[#f3f4f6]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Alur kerja cepat
          </h2>
          <p className="text-xs text-[#9aa3ad] hidden sm:block">
            Semua file tetap tersimpan lokal di browser Anda
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={onOpenStudio}
            className="group text-left rounded-xl bg-[#181b20] border border-[#262b31] p-5 hover:border-[#6b531b] hover:bg-[#1b1f25] transition-colors cursor-pointer flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono tabular-nums text-[#ffd23f]">01</span>
              <Sparkles
                className="w-4 h-4 text-[#9aa3ad] group-hover:text-[#ffd23f] transition-colors"
                aria-hidden="true"
              />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-[#f3f4f6]">Naskah & Mesin Visual</h3>
              <p className="text-xs text-[#9aa3ad] leading-relaxed">
                Olah cerita otomatis, pilih Mesin Bawaan WebGL2 atau paket modul ES (.zip), dan
                cek visual setiap adegan.
              </p>
            </div>
            <span className="mt-auto pt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#ffd23f]">
              <span>Masuk ke Studio</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenTimeline}
            className="group text-left rounded-xl bg-[#181b20] border border-[#262b31] p-5 hover:border-[#2d586b] hover:bg-[#1b1f25] transition-colors cursor-pointer flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono tabular-nums text-[#7dd3fc]">02</span>
              <SlidersHorizontal
                className="w-4 h-4 text-[#9aa3ad] group-hover:text-[#7dd3fc] transition-colors"
                aria-hidden="true"
              />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-[#f3f4f6]">Editor Timeline Audio</h3>
              <p className="text-xs text-[#9aa3ad] leading-relaxed">
                Geser narator dan efek suara langsung di atas garis waktu adegan, atur volume,
                mute, dan snap otomatis.
              </p>
            </div>
            <span className="mt-auto pt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#7dd3fc]">
              <span>Rapikan Audio & SFX</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenRender}
            className="group text-left rounded-xl bg-[#181b20] border border-[#262b31] p-5 hover:border-[#4b5563] hover:bg-[#1b1f25] transition-colors cursor-pointer flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono tabular-nums text-[#d1d5db]">03</span>
              <Film
                className="w-4 h-4 text-[#9aa3ad] group-hover:text-[#f3f4f6] transition-colors"
                aria-hidden="true"
              />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-[#f3f4f6]">Ekspor Video MP4</h3>
              <p className="text-xs text-[#9aa3ad] leading-relaxed">
                Render frame demi frame dengan campuran narator serta SFX dari timeline langsung
                ke file MP4 H.264 + AAC.
              </p>
            </div>
            <span className="mt-auto pt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#e5e7eb]">
              <span>Menuju Render MP4</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </button>
        </div>
      </section>

      {/* Projects list */}
      <section aria-labelledby="home-projects-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <h2
              id="home-projects-heading"
              className="text-lg sm:text-xl font-bold text-[#f3f4f6]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Proyek terbaru
            </h2>
            <p className="text-xs text-[#9aa3ad]">
              Pilih proyek untuk melanjutkan pengeditan atau buat cerita baru.
            </p>
          </div>
          <button
            type="button"
            data-testid="home-create-project"
            onClick={onCreateProject}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#262b33] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-[#ffd23f]" aria-hidden="true" />
            <span>Proyek Baru</span>
          </button>
        </div>

        {recentProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2c3440] bg-[#14171c] px-6 py-10 text-center space-y-3">
            <FolderOpen className="w-6 h-6 text-[#6b7280] mx-auto" aria-hidden="true" />
            <p className="text-sm text-[#d1d5db] font-medium">Belum ada proyek tersimpan</p>
            <p className="text-xs text-[#9aa3ad]">
              Mulai dengan membuat proyek baru atau langsung buka Studio.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onCreateProject}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#ffd23f] text-[#1c1408] text-xs font-semibold hover:bg-[#ffdc66] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Buat Proyek Pertama</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentProjects.map((project) => {
              const isActive = project.id === activeProjectId;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onSelectProject(project.id)}
                  className={`text-left rounded-xl bg-[#181b20] border p-5 transition-colors cursor-pointer flex flex-col gap-3 ${
                    isActive
                      ? 'border-[#6b531b] hover:border-[#ffd23f]'
                      : 'border-[#262b31] hover:border-[#3e4652] hover:bg-[#1b1f25]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-[#f3f4f6] line-clamp-1">
                      {project.title}
                    </h3>
                    {isActive && (
                      <span className="text-[11px] font-medium text-[#ffd23f] shrink-0">
                        Terbuka
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#9aa3ad] leading-relaxed line-clamp-2 min-h-[2.5rem]">
                    {project.idea || 'Belum ada ringkasan ide cerita.'}
                  </p>
                  <div className="mt-auto pt-3 border-t border-[#23272e] flex items-center justify-between gap-2 text-xs text-[#8b949e]">
                    <span className="font-mono tabular-nums">
                      {project.parts.length} part
                    </span>
                    <span className="truncate">{formatUpdatedDate(project.updatedAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Quiet footer */}
      <footer className="pt-8 border-t border-[#23272e] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#8b949e]">
        <div className="flex items-center gap-2">
          <Cpu className="w-3.5 h-3.5 text-[#9aa3ad]" aria-hidden="true" />
          <span>UsupStudioRendering · Pengembang: Usupdev</span>
        </div>
        <span>Semua proyek, paket mesin, dan audio diproses langsung di browser.</span>
      </footer>
    </div>
  );
}
