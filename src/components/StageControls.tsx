import { CheckCircle2, AlertCircle, XCircle } from 'lucide-react';
import { getShotDisplayLabel } from '../utils/engineHelpers';
import type { CapabilityReport, Story, StoryTimeline } from '../types/story';

interface StageControlsProps {
  story: Story;
  timeline: StoryTimeline;
  activeShotIndex: number;
  engineReady: boolean;
  capabilities: CapabilityReport | null;
  onSelectShot: (shotIndex: number) => void;
}

const ROADMAP_STAGES = [
  {
    number: '1',
    title: 'Mesin WebGL2 & font Montserrat 800',
    description: 'Mesin animasi asli berjalan dan font Montserrat 800 siap dipakai.',
    status: 'Selesai',
    state: 'done' as const,
  },
  {
    number: '2',
    title: 'Editor JSON, unggah file & slider pratinjau',
    description: 'Ubah cerita.json, validasi error, ubah ukuran dinamis, dan geser waktu.',
    status: 'Selesai',
    state: 'done' as const,
  },
  {
    number: '3',
    title: 'Render MP4 H.264 (WebCodecs & Mediabunny)',
    description: 'Proses encode sesuai FPS JSON dengan progres, batal, dan unduh.',
    status: 'Selesai',
    state: 'done' as const,
  },
  {
    number: '4',
    title: 'Gabungkan audio narator ke MP4',
    description: 'Unggah rekaman suara narasi, pratinjau tersinkron, dan encode AAC ke MP4.',
    status: 'Selesai',
    state: 'done' as const,
  },
];

export function StageControls({
  story,
  timeline,
  activeShotIndex,
  engineReady,
  capabilities,
  onSelectShot,
}: StageControlsProps) {
  return (
    <div className="flex flex-col gap-6">
      {/* Shot details list */}
      <section
        aria-label="Daftar adegan aktif"
        className="rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-3"
      >
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-semibold text-[#f3f4f6]">Daftar adegan</h2>
          <span className="text-xs text-[#9aa3ad] font-mono tabular-nums whitespace-nowrap shrink-0">
            {story.shots.length} adegan
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {story.shots.map((shot, idx) => {
            const isSelected = idx === activeShotIndex;
            const isOddLast = story.shots.length % 2 === 1 && idx === story.shots.length - 1;
            const angleText = getShotDisplayLabel(shot);
            const subtitle =
              shot.kartu === 'intro'
                ? 'Kartu intro'
                : shot.kartu === 'outro'
                  ? 'Kartu penutup'
                  : shot.label || shot.teks?.[0] || angleText;

            return (
              <button
                key={`${shot.tipe ?? shot.angle ?? 'skill'}-${idx}`}
                type="button"
                onClick={() => onSelectShot(idx)}
                disabled={!engineReady}
                aria-pressed={isSelected}
                className={`min-h-[48px] w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isOddLast ? 'sm:col-span-2' : ''
                } ${
                  isSelected
                    ? 'bg-[#2a2414] border-[#ffd23f] text-[#f3f4f6]'
                    : 'bg-[#1f2329] border-[#2c323b] text-[#d1d5db] hover:bg-[#262b32]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">
                    Adegan {idx + 1} · {angleText}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#9aa3ad] shrink-0">
                    {shot.durasi} dtk
                  </span>
                </div>
                <div className="text-xs text-[#9aa3ad] mt-0.5 truncate">{subtitle}</div>
              </button>
            );
          })}
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 pt-3 border-t border-[#262b31]">
          <div>
            <dt className="text-xs text-[#9aa3ad]">Resolusi</dt>
            <dd className="text-sm font-mono tabular-nums text-[#f3f4f6] mt-0.5">
              {timeline.width}×{timeline.height}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#9aa3ad]">Laju Frame</dt>
            <dd className="text-sm font-mono tabular-nums text-[#f3f4f6] mt-0.5">
              {timeline.fps} FPS
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#9aa3ad]">Total Frame</dt>
            <dd className="text-sm font-mono tabular-nums text-[#f3f4f6] mt-0.5">
              {timeline.totalFrames}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#9aa3ad]">Durasi</dt>
            <dd className="text-sm font-mono tabular-nums text-[#f3f4f6] mt-0.5">
              {timeline.totalSeconds.toFixed(1)} dtk
            </dd>
          </div>
        </dl>
      </section>

      {/* Browser compatibility readout */}
      <section
        id="kompatibilitas"
        aria-label="Kesiapan browser"
        className="rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-3"
      >
        <h2 className="text-base font-semibold text-[#f3f4f6]">Kesiapan browser</h2>
        <ul className="divide-y divide-[#262b31]">
          {capabilities?.items.map((item) => (
            <li key={item.id} className="py-3 first:pt-1 last:pb-1 flex items-start gap-3">
              {item.status === 'ok' && (
                <CheckCircle2
                  className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              {item.status === 'warning' && (
                <AlertCircle
                  className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              {item.status === 'error' && (
                <XCircle
                  className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#e5e7eb]">{item.label}</span>
                  <span className="text-xs text-[#9aa3ad] whitespace-nowrap shrink-0">
                    {item.status === 'ok'
                      ? 'Siap'
                      : item.status === 'warning'
                        ? 'Catatan'
                        : 'Tidak didukung'}
                  </span>
                </div>
                <p className="text-xs text-[#9aa3ad] leading-relaxed mt-0.5">{item.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Plain roadmap of upcoming stages */}
      <section
        id="tahapan"
        aria-label="Tahapan pengerjaan"
        className="rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-3"
      >
        <h2 className="text-base font-semibold text-[#f3f4f6]">Tahapan pengerjaan</h2>
        <ol className="divide-y divide-[#262b31]">
          {ROADMAP_STAGES.map((stage) => (
            <li key={stage.number} className="py-3 first:pt-1 last:pb-1 flex items-start gap-3">
              <span className="font-mono text-xs tabular-nums mt-0.5 w-5 shrink-0 font-semibold text-[#4ade80]">
                0{stage.number}.
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-[#f3f4f6]">
                    {stage.title}
                  </span>
                  <span className="text-xs whitespace-nowrap shrink-0 text-[#4ade80]">
                    {stage.status}
                  </span>
                </div>
                <p className="text-xs text-[#8b949e] leading-relaxed mt-0.5">
                  {stage.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
