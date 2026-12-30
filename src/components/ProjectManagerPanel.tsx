import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FolderKanban,
  Package,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatRelativeTimeId,
  getActivePart,
  type StudioProject,
} from '../utils/projectStorage';

interface ProjectManagerPanelProps {
  projects: StudioProject[];
  activeProject: StudioProject | null;
  activeSkillName: string | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  noticeMessage: string | null;
  errorMessage: string | null;
  mobileMode?: boolean;
  disabled?: boolean;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (title: string, idea: string) => void;
  onRenameProject: (projectId: string, nextTitle: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onUpdateProjectIdea: (idea: string) => void;
  onSelectPart: (partId: string) => void;
  onAddPart: () => void;
  onDeletePart: (partId: string) => void;
  onAttachActiveSkill: () => void;
  onUploadSkillZipForProject: (file: File) => void;
  onClearProjectSkill: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export function ProjectManagerPanel({
  projects,
  activeProject,
  activeSkillName,
  saveStatus,
  noticeMessage,
  errorMessage,
  mobileMode = false,
  disabled = false,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onUpdateProjectIdea,
  onSelectPart,
  onAddPart,
  onDeletePart,
  onAttachActiveSkill,
  onUploadSkillZipForProject,
  onClearProjectSkill,
  onExportBackup,
  onImportBackup,
}: ProjectManagerPanelProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newIdea, setNewIdea] = useState('');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [confirmDeletePartId, setConfirmDeletePartId] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const skillZipInputRef = useRef<HTMLInputElement | null>(null);

  const btnMinH = mobileMode ? 'min-h-[44px]' : 'min-h-[38px]';
  const activePart = activeProject ? getActivePart(activeProject) : null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim() || 'Proyek Baru';
    onCreateProject(title, newIdea.trim());
    setNewTitle('');
    setNewIdea('');
    setIsCreating(false);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingId || !renameValue.trim()) return;
    onRenameProject(renamingId, renameValue.trim());
    setRenamingId(null);
    setRenameValue('');
  };

  const saveLabel =
    saveStatus === 'saving'
      ? 'Menyimpan...'
      : saveStatus === 'saved'
        ? 'Tersimpan otomatis'
        : saveStatus === 'error'
          ? 'Gagal menyimpan'
          : '';

  return (
    <section
      id="proyek"
      data-testid="project-manager-panel"
      aria-label="Daftar proyek dan part"
      className="rounded-xl bg-[#181b20] border border-[#262b31] p-4 space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#f3f4f6] inline-flex items-center gap-1.5">
            <FolderKanban className="w-4 h-4 text-[#ffd23f] shrink-0" aria-hidden="true" />
            Proyek
          </h2>
          {saveLabel && (
            <p
              data-testid="project-save-status"
              className={`text-[11px] leading-snug ${
                saveStatus === 'error' ? 'text-[#fca5a5]' : 'text-[#8b949e]'
              }`}
            >
              {saveLabel}
            </p>
          )}
        </div>

        <button
          type="button"
          data-testid="btn-new-project-toggle"
          onClick={() => {
            setIsCreating((prev) => !prev);
            setConfirmDeleteProjectId(null);
          }}
          disabled={disabled}
          className={`${btnMinH} inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#ffd23f] text-[#1c1408] text-xs font-semibold hover:bg-[#ffdc66] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0`}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Baru
        </button>
      </div>

      {/* Inline create form */}
      {isCreating && (
        <form
          onSubmit={handleCreateSubmit}
          data-testid="new-project-form"
          className="rounded-lg bg-[#111317] border border-[#2c323b] p-3 space-y-2.5"
        >
          <div className="space-y-1">
            <label htmlFor="new-project-title" className="block text-[11px] font-medium text-[#d1d5db]">
              Judul proyek
            </label>
            <input
              id="new-project-title"
              data-testid="new-project-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Misal: Kumbang Penjaga Sawah"
              autoFocus
              className="w-full min-h-[44px] rounded-lg bg-[#181b20] border border-[#2c323b] px-3 py-2 text-xs text-[#f3f4f6] placeholder:text-[#5c6470] focus:outline-none focus:border-[#ffd23f]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="new-project-idea" className="block text-[11px] font-medium text-[#d1d5db]">
              Ide cerita (opsional)
            </label>
            <textarea
              id="new-project-idea"
              data-testid="new-project-idea"
              value={newIdea}
              onChange={(e) => setNewIdea(e.target.value)}
              rows={2}
              placeholder="Ringkasan singkat ide cerita..."
              className="w-full rounded-lg bg-[#181b20] border border-[#2c323b] px-3 py-2 text-xs text-[#f3f4f6] placeholder:text-[#5c6470] resize-none focus:outline-none focus:border-[#ffd23f]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              data-testid="btn-confirm-create-project"
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#ffd23f] text-[#1c1408] text-xs font-semibold hover:bg-[#ffdc66] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Simpan
            </button>
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#d1d5db] hover:bg-[#272c34] cursor-pointer"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Alerts */}
      {errorMessage && (
        <div
          role="alert"
          data-testid="project-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-3 py-2 flex items-start gap-2 text-[11px] text-[#fecaca]"
        >
          <AlertCircle className="w-3.5 h-3.5 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
          <span className="leading-snug">{errorMessage}</span>
        </div>
      )}
      {noticeMessage && !errorMessage && (
        <p
          role="status"
          data-testid="project-notice"
          className="rounded-lg bg-[#14251b] border border-[#245938] px-3 py-2 text-[11px] text-[#bbf7d0] leading-snug"
        >
          {noticeMessage}
        </p>
      )}

      {/* Project list */}
      <div className="space-y-1.5" role="list" aria-label="Daftar proyek tersimpan">
        {projects.length === 0 ? (
          <p className="text-xs text-[#8b949e] py-2">
            Belum ada proyek. Tekan &ldquo;Baru&rdquo; untuk memulai.
          </p>
        ) : (
          projects.map((proj) => {
            const isSelected = activeProject?.id === proj.id;
            const isRenaming = renamingId === proj.id;
            const isConfirmDelete = confirmDeleteProjectId === proj.id;

            return (
              <div
                key={proj.id}
                role="listitem"
                data-testid={`project-item-${proj.id}`}
                className={`rounded-lg border transition-colors ${
                  isSelected
                    ? 'bg-[#222018] border-[#ffd23f]/60'
                    : 'bg-[#111317] border-[#262b31] hover:border-[#38404b]'
                }`}
              >
                {isRenaming ? (
                  <form onSubmit={handleRenameSubmit} className="p-2 flex items-center gap-1.5">
                    <label htmlFor={`rename-${proj.id}`} className="sr-only">
                      Nama baru proyek
                    </label>
                    <input
                      id={`rename-${proj.id}`}
                      data-testid="rename-project-input"
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      autoFocus
                      className="flex-1 min-w-0 min-h-[40px] rounded bg-[#181b20] border border-[#ffd23f] px-2.5 text-xs text-[#f3f4f6] focus:outline-none"
                    />
                    <button
                      type="submit"
                      data-testid="btn-confirm-rename-project"
                      aria-label="Simpan nama"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded bg-[#ffd23f] text-[#1c1408] cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      aria-label="Batal ganti nama"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded bg-[#1f2329] text-[#cbd5e1] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <div className="p-2.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className="w-full text-left cursor-pointer focus:outline-none"
                    >
                      <p className="text-xs font-semibold text-[#f3f4f6] truncate">
                        {proj.title}
                      </p>
                      <p className="text-[11px] text-[#8b949e] tabular-nums">
                        {proj.parts.length} part · {formatRelativeTimeId(proj.updatedAt)}
                      </p>
                    </button>

                    {isSelected && !isConfirmDelete && (
                      <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[#2c323b]/60">
                        <button
                          type="button"
                          data-testid="btn-rename-project"
                          onClick={() => {
                            setRenamingId(proj.id);
                            setRenameValue(proj.title);
                          }}
                          disabled={disabled}
                          title="Ganti nama proyek"
                          className={`${btnMinH} inline-flex items-center justify-center gap-1 px-2 rounded bg-[#1c2026] border border-[#2c323b] text-[11px] font-medium text-[#d1d5db] hover:bg-[#262b33] cursor-pointer disabled:opacity-45`}
                        >
                          <Pencil className="w-3 h-3" aria-hidden="true" />
                          <span className="truncate">Nama</span>
                        </button>
                        <button
                          type="button"
                          data-testid="btn-duplicate-project"
                          onClick={() => onDuplicateProject(proj.id)}
                          disabled={disabled}
                          title="Duplikat proyek"
                          className={`${btnMinH} inline-flex items-center justify-center gap-1 px-2 rounded bg-[#1c2026] border border-[#2c323b] text-[11px] font-medium text-[#d1d5db] hover:bg-[#262b33] cursor-pointer disabled:opacity-45`}
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span className="truncate">Salin</span>
                        </button>
                        <button
                          type="button"
                          data-testid="btn-delete-project"
                          onClick={() => setConfirmDeleteProjectId(proj.id)}
                          disabled={disabled}
                          title="Hapus proyek"
                          className={`${btnMinH} inline-flex items-center justify-center gap-1 px-2 rounded bg-[#2a1517] border border-[#5c2629] text-[11px] font-medium text-[#fca5a5] hover:bg-[#381b1e] cursor-pointer disabled:opacity-45`}
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span className="truncate">Hapus</span>
                        </button>
                      </div>
                    )}

                    {isConfirmDelete && (
                      <div
                        data-testid="confirm-delete-project-box"
                        className="rounded bg-[#2a1517] border border-[#7f2d32] p-2 space-y-2"
                      >
                        <p className="text-[11px] text-[#fee2e2] leading-snug">
                          Hapus proyek &ldquo;{proj.title}&rdquo; beserta semua part?
                        </p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid="btn-confirm-delete-project"
                            onClick={() => {
                              onDeleteProject(proj.id);
                              setConfirmDeleteProjectId(null);
                            }}
                            className="min-h-[40px] flex-1 px-2 py-1 rounded bg-[#dc2626] text-white text-[11px] font-semibold hover:bg-[#ef4444] cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProjectId(null)}
                            className="min-h-[40px] flex-1 px-2 py-1 rounded bg-[#1f2329] border border-[#2c323b] text-[11px] font-semibold text-[#d1d5db] hover:bg-[#272c34] cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Active project details: idea, parts, attached skill zip */}
      {activeProject && (
        <div className="border-t border-[#262b31] pt-3.5 space-y-3.5">
          {/* Idea */}
          <div className="space-y-1">
            <label
              htmlFor="active-project-idea"
              className="block text-[11px] font-semibold text-[#d1d5db]"
            >
              Ide cerita proyek
            </label>
            <textarea
              id="active-project-idea"
              data-testid="active-project-idea"
              value={activeProject.idea}
              onChange={(e) => onUpdateProjectIdea(e.target.value)}
              disabled={disabled}
              rows={2}
              placeholder="Catat ide utama cerita ini..."
              className="w-full rounded-lg bg-[#111317] border border-[#2c323b] px-2.5 py-2 text-xs text-[#e5e7eb] placeholder:text-[#5c6470] resize-y focus:outline-none focus:border-[#ffd23f] disabled:opacity-60"
            />
          </div>

          {/* Parts list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#d1d5db]">
                Daftar Part ({activeProject.parts.length})
              </span>
              <button
                type="button"
                data-testid="btn-add-part"
                onClick={onAddPart}
                disabled={disabled}
                className={`${btnMinH} inline-flex items-center gap-1 px-2.5 rounded-lg bg-[#1f2329] border border-[#2c323b] text-[11px] font-semibold text-[#e5e7eb] hover:bg-[#272c34] cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0`}
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                Part
              </button>
            </div>

            <div className="space-y-1" role="list" aria-label="Daftar part proyek">
              {activeProject.parts.map((part) => {
                const isPartActive = activePart?.id === part.id;
                const isConfirmPartDel = confirmDeletePartId === part.id;
                return (
                  <div key={part.id} role="listitem" className="space-y-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid={`part-item-${part.number}`}
                        onClick={() => onSelectPart(part.id)}
                        disabled={disabled}
                        className={`flex-1 min-w-0 ${btnMinH} px-2.5 py-1.5 rounded-lg border text-left text-xs font-medium truncate transition-colors cursor-pointer disabled:opacity-45 ${
                          isPartActive
                            ? 'bg-[#2a2414] border-[#ffd23f] text-[#ffd23f]'
                            : 'bg-[#111317] border-[#262b31] text-[#cbd5e1] hover:bg-[#1c2026]'
                        }`}
                      >
                        {part.title}
                        {part.script.trim() ? ' · ada naskah' : ''}
                      </button>

                      {activeProject.parts.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Hapus ${part.title}`}
                          onClick={() =>
                            setConfirmDeletePartId(isConfirmPartDel ? null : part.id)
                          }
                          disabled={disabled}
                          className={`${btnMinH} min-w-[40px] inline-flex items-center justify-center rounded-lg bg-[#1c2026] border border-[#2c323b] text-[#9aa3ad] hover:text-[#fca5a5] hover:border-[#5c2629] cursor-pointer disabled:opacity-45`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {isConfirmPartDel && (
                      <div className="flex items-center gap-1.5 pl-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePart(part.id);
                            setConfirmDeletePartId(null);
                          }}
                          className="min-h-[38px] flex-1 px-2 rounded bg-[#dc2626] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Hapus {part.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePartId(null)}
                          className="min-h-[38px] px-2.5 rounded bg-[#1f2329] border border-[#2c323b] text-[11px] text-[#d1d5db] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Attached skill (.zip) */}
          <div className="space-y-2 border-t border-[#262b31] pt-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#d1d5db]">
              <Package className="w-3.5 h-3.5 text-[#ffd23f]" aria-hidden="true" />
              Skill proyek (.zip)
            </span>

            {activeProject.skill ? (
              <div className="rounded-lg bg-[#111317] border border-[#2c323b] px-2.5 py-2 space-y-1.5">
                <p className="text-xs font-semibold text-[#e5e7eb] truncate">
                  {activeProject.skill.name}
                </p>
                <p className="text-[11px] text-[#8b949e] truncate tabular-nums">
                  {activeProject.skill.fileName} · {(activeProject.skill.sizeBytes / 1024).toFixed(1)} KB
                </p>
                <button
                  type="button"
                  onClick={onClearProjectSkill}
                  disabled={disabled}
                  className="text-[11px] font-medium text-[#fca5a5] hover:underline cursor-pointer disabled:opacity-45"
                >
                  Lepas skill dari proyek
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-[#8b949e] leading-snug">
                Belum ada file skill .zip terlampir.
              </p>
            )}

            <div className="flex flex-col gap-1.5">
              {activeSkillName && (
                <button
                  type="button"
                  data-testid="btn-attach-active-skill"
                  onClick={onAttachActiveSkill}
                  disabled={disabled}
                  className={`${btnMinH} w-full inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#1f2329] border border-[#2c323b] text-[11px] font-semibold text-[#e5e7eb] hover:bg-[#272c34] cursor-pointer disabled:opacity-45`}
                >
                  Simpan &ldquo;{activeSkillName}&rdquo; ke proyek
                </button>
              )}

              <input
                ref={skillZipInputRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onUploadSkillZipForProject(file);
                }}
              />
              <button
                type="button"
                onClick={() => skillZipInputRef.current?.click()}
                disabled={disabled}
                className={`${btnMinH} w-full inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#1c2026] border border-[#2c323b] text-[11px] font-medium text-[#cbd5e1] hover:bg-[#262b33] cursor-pointer disabled:opacity-45`}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Lampirkan .zip skill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backup Export & Import (single self-contained file) */}
      <div className="border-t border-[#262b31] pt-3 space-y-1.5">
        <p className="text-[11px] font-semibold text-[#d1d5db]">Cadangan satu file</p>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="btn-export-project"
            onClick={onExportBackup}
            disabled={!activeProject || disabled}
            className={`${btnMinH} inline-flex items-center justify-center gap-1.5 px-2 rounded-lg bg-[#1c2026] border border-[#2c323b] text-[11px] font-semibold text-[#e5e7eb] hover:bg-[#262b33] disabled:opacity-45 cursor-pointer`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Ekspor
          </button>

          <input
            ref={importInputRef}
            data-testid="input-import-project"
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onImportBackup(file);
            }}
          />
          <button
            type="button"
            data-testid="btn-import-project"
            onClick={() => importInputRef.current?.click()}
            disabled={disabled}
            className={`${btnMinH} inline-flex items-center justify-center gap-1.5 px-2 rounded-lg bg-[#1c2026] border border-[#2c323b] text-[11px] font-semibold text-[#e5e7eb] hover:bg-[#262b33] disabled:opacity-45 cursor-pointer`}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Impor
          </button>
        </div>
      </div>
    </section>
  );
}
