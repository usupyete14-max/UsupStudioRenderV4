import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Boxes,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Palette,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  parseClaudeSkillMarkdown,
  parseClaudeSkillZipBuffer,
  type SkillPackage,
} from '../utils/skillPackage';
import {
  detectZipPackageFormat,
  parseEnginePackageZipBuffer,
  type EnginePackageV1,
} from '../utils/enginePackage';
import { buildSkillRulesTemplate } from '../utils/jsonTemplate';

interface SkillManagerPanelProps {
  skills: SkillPackage[];
  selectedSkillId: string | null;
  builtinEngineId?: 'webgl2' | 'kartun2d';
  enginePackages?: EnginePackageV1[];
  selectedEnginePackageId?: string | null;
  skillRuntimeError: string | null;
  disabled: boolean;
  onSelectBuiltinEngine?: (engineId: 'webgl2' | 'kartun2d') => void;
  onSaveSkill: (skill: SkillPackage) => Promise<void>;
  onSelectSkill: (skillId: string | null) => void;
  onDeleteSkill: (skillId: string) => Promise<void>;
  onSaveEnginePackage?: (pkg: EnginePackageV1) => Promise<void>;
  onSelectEnginePackage?: (packageId: string | null) => void;
  onDeleteEnginePackage?: (packageId: string) => Promise<void>;
}

type PendingUpload =
  | { kind: 'legacy'; skill: SkillPackage }
  | { kind: 'engine-v1'; pkg: EnginePackageV1 };

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SkillManagerPanel({
  skills,
  selectedSkillId,
  builtinEngineId = 'webgl2',
  enginePackages = [],
  selectedEnginePackageId = null,
  skillRuntimeError,
  disabled,
  onSelectBuiltinEngine,
  onSaveSkill,
  onSelectSkill,
  onDeleteSkill,
  onSaveEnginePackage,
  onSelectEnginePackage,
  onDeleteEnginePackage,
}: SkillManagerPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formatDocPkg, setFormatDocPkg] = useState<EnginePackageV1 | null>(null);
  const [copiedRules, setCopiedRules] = useState(false);
  const copyRulesTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyRulesTimerRef.current !== null) {
        window.clearTimeout(copyRulesTimerRef.current);
      }
    };
  }, []);

  const handleCopySkillRules = async () => {
    const text = buildSkillRulesTemplate();
    let ok = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        ok = document.execCommand('copy');
        document.body.removeChild(area);
      } catch {
        ok = false;
      }
    }
    if (!ok) return;
    setCopiedRules(true);
    if (copyRulesTimerRef.current !== null) {
      window.clearTimeout(copyRulesTimerRef.current);
    }
    copyRulesTimerRef.current = window.setTimeout(() => {
      copyRulesTimerRef.current = null;
      setCopiedRules(false);
    }, 2000);
  };

  const isBuiltinWebglActive =
    selectedSkillId === null && selectedEnginePackageId === null && builtinEngineId === 'webgl2';
  const isKartun2DActive =
    selectedSkillId === null && selectedEnginePackageId === null && builtinEngineId === 'kartun2d';

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadError(null);
    const lowerName = file.name.toLowerCase();

    try {
      // Standalone Claude SKILL.md / markdown file
      if (lowerName.endsWith('.md')) {
        const text = await file.text();
        const parsedMd = parseClaudeSkillMarkdown(text, file.name);
        if (!parsedMd.ok) {
          setUploadError(parsedMd.message);
          return;
        }
        setPendingUpload({ kind: 'legacy', skill: parsedMd.skill });
        return;
      }

      const buffer = await file.arrayBuffer();
      const format = await detectZipPackageFormat(buffer);

      if (format === 'engine-v1' && onSaveEnginePackage) {
        const parsedV1 = await parseEnginePackageZipBuffer(buffer, file.name);
        if (!parsedV1.ok) {
          setUploadError(parsedV1.message);
          return;
        }
        setPendingUpload({ kind: 'engine-v1', pkg: parsedV1.pkg });
        return;
      }

      // Supports both legacy engine skill .zip and Claude Skill .zip / .skill packages
      const parsed = await parseClaudeSkillZipBuffer(buffer, file.name);
      if (!parsed.ok) {
        setUploadError(parsed.message);
        return;
      }
      setPendingUpload({ kind: 'legacy', skill: parsed.skill });
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? `Gagal membaca file paket: ${err.message}`
          : 'Gagal membaca file paket.',
      );
    }
  };

  const handleConfirmSave = async () => {
    if (!pendingUpload || isSaving) return;
    setIsSaving(true);
    setUploadError(null);
    try {
      if (pendingUpload.kind === 'engine-v1') {
        await onSaveEnginePackage?.(pendingUpload.pkg);
      } else {
        await onSaveSkill(pendingUpload.skill);
      }
      setPendingUpload(null);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? `Gagal menyimpan paket: ${err.message}`
          : 'Gagal menyimpan paket ke IndexedDB.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const hasAnyError =
    Boolean(skillRuntimeError) &&
    (selectedSkillId !== null || selectedEnginePackageId !== null);

  return (
    <section
      id="skill"
      aria-label="Pilihan mesin dan paket animasi"
      className="scroll-mt-20 rounded-xl bg-[#181b20] border border-[#262b31] p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <h2 className="text-base font-semibold text-[#f3f4f6]">Mesin &amp; Skill Claude</h2>
          <p className="text-xs text-[#9aa3ad] leading-relaxed">
            Pilih <strong className="text-[#f3f4f6]">Mesin Bawaan (WebGL2)</strong>,{' '}
            <strong className="text-[#fde68a]">Kartun 2D (Ilustrasi)</strong>, Paket Mesin v1 (
            <span className="font-mono text-[#d1d5db]">manifest.json</span>), atau Skill Claude (
            <span className="font-mono text-[#d1d5db]">.skill / .zip / SKILL.md</span>).
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,.skill,.md,application/zip,text/markdown,text/plain"
          data-testid="skill-file-input"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="btn-copy-skill-rules"
            onClick={() => void handleCopySkillRules()}
            className={`min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              copiedRules
                ? 'bg-[#14251b] border-[#245938] text-[#bbf7d0]'
                : 'bg-[#1f2329] border-[#2c323b] text-[#e5e7eb] hover:bg-[#272c34]'
            }`}
          >
            {copiedRules ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#4ade80]" aria-hidden="true" />
                Aturan tersalin
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Salin Aturan Skill
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="btn-upload-skill"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#272c34] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Upload Skill / Mesin
          </button>
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          data-testid="skill-upload-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#fecaca]"
        >
          <AlertTriangle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
          <span className="leading-relaxed break-words">{uploadError}</span>
        </div>
      )}

      {hasAnyError && (
        <div
          role="alert"
          data-testid="skill-runtime-error"
          className="rounded-lg bg-[#2a1517] border border-[#7f2d32] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#fecaca]"
        >
          <AlertTriangle className="w-4 h-4 text-[#f87171] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold text-[#fee2e2]">Error dari mesin</p>
            <p className="leading-relaxed break-words">{skillRuntimeError}</p>
          </div>
        </div>
      )}

      <div className="space-y-2" role="radiogroup" aria-label="Pilih mesin animasi">
        {/* Default built-in WebGL2 engine */}
        <button
          type="button"
          data-testid="skill-option-builtin"
          role="radio"
          aria-checked={isBuiltinWebglActive}
          disabled={disabled}
          onClick={() => (onSelectBuiltinEngine ? onSelectBuiltinEngine('webgl2') : onSelectSkill(null))}
          className={`w-full text-left rounded-lg border px-3.5 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            isBuiltinWebglActive
              ? 'bg-[#242014] border-[#ffd23f] text-[#f3f4f6]'
              : 'bg-[#12151a] border-[#262b31] text-[#d1d5db] hover:bg-[#1a1f27]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Cpu
              className={`w-4 h-4 shrink-0 ${
                isBuiltinWebglActive ? 'text-[#ffd23f]' : 'text-[#8b949e]'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">Mesin Bawaan (WebGL2)</p>
              <p className="text-[11px] text-[#9aa3ad] truncate">
                WebGL2 3D · 8 latar · validasi penuh &amp; pemeriksaan visual.
              </p>
            </div>
          </div>
          {isBuiltinWebglActive && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#ffd23f] shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Aktif
            </span>
          )}
        </button>

        {/* Built-in Flat 2D Cartoon & Storybook Illustration engine */}
        <button
          type="button"
          data-testid="skill-option-kartun2d"
          role="radio"
          aria-checked={isKartun2DActive}
          disabled={disabled}
          onClick={() => onSelectBuiltinEngine?.('kartun2d')}
          className={`w-full text-left rounded-lg border px-3.5 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            isKartun2DActive
              ? 'bg-[#242014] border-[#ffd23f] text-[#f3f4f6]'
              : 'bg-[#12151a] border-[#262b31] text-[#d1d5db] hover:bg-[#1a1f27]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Palette
              className={`w-4 h-4 shrink-0 ${
                isKartun2DActive ? 'text-[#ffd23f]' : 'text-[#8b949e]'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">Mesin Kartun 2D (Ilustrasi Cerita)</p>
              <p className="text-[11px] text-[#9aa3ad] truncate">
                Canvas 2D · Multi-tokoh · 12 latar · Siap pakai.
              </p>
            </div>
          </div>
          {isKartun2DActive && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#ffd23f] shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Aktif
            </span>
          )}
        </button>

        {/* New format v1 ES module engine packages */}
        {enginePackages.map((pkg) => {
          const isActive = selectedEnginePackageId === pkg.id;
          return (
            <div
              key={pkg.id}
              data-testid={`engine-pkg-item-${pkg.id}`}
              className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                isActive
                  ? 'bg-[#12222c] border-[#7dd3fc]'
                  : 'bg-[#12151a] border-[#262b31] hover:bg-[#1a1f27]'
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={isActive}
                disabled={disabled}
                onClick={() => onSelectEnginePackage?.(pkg.id)}
                className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <Boxes
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#7dd3fc]' : 'text-[#7c8794]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#f3f4f6] truncate flex items-center gap-1.5">
                    <span className="truncate">{pkg.name}</span>
                    <span className="text-[10px] font-mono text-[#7dd3fc] shrink-0">
                      v{pkg.manifest.versi}
                    </span>
                  </p>
                  <p className="text-[11px] text-[#9aa3ad] truncate font-mono tabular-nums">
                    {pkg.manifest.lebar}×{pkg.manifest.tinggi} · {pkg.manifest.fps} FPS · {formatKb(pkg.sizeBytes)} · Modul ES
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {isActive && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7dd3fc]">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Aktif
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setFormatDocPkg(pkg)}
                  title={`Lihat dokumentasi ${pkg.manifest.format}`}
                  aria-label={`Lihat format cerita ${pkg.name}`}
                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#9aa3ad] hover:text-[#bae6fd] hover:bg-[#162933] transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid={`engine-pkg-delete-${pkg.id}`}
                  aria-label={`Hapus paket mesin ${pkg.name}`}
                  disabled={disabled}
                  onClick={() => void onDeleteEnginePackage?.(pkg.id)}
                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#9aa3ad] hover:text-[#f87171] hover:bg-[#2a1517] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}

        {/* Uploaded legacy skills list (unchanged behavior) */}
        {skills.map((skill) => {
          const isActive = selectedSkillId === skill.id && selectedEnginePackageId === null;
          return (
            <div
              key={skill.id}
              data-testid={`skill-item-${skill.id}`}
              className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                isActive
                  ? 'bg-[#242014] border-[#ffd23f]'
                  : 'bg-[#12151a] border-[#262b31] hover:bg-[#1a1f27]'
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={isActive}
                disabled={disabled}
                onClick={() => onSelectSkill(skill.id)}
                className="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-not-allowed"
              >
                <p className="text-xs font-semibold text-[#f3f4f6] truncate">
                  {skill.name}
                </p>
                <p className="text-[11px] text-[#9aa3ad] truncate">
                  {skill.kind === 'prompt'
                    ? `${skill.fileName} · ${formatKb(skill.sizeBytes)} · Skill Claude (Instruksi AI + WebGL2)`
                    : `${skill.fileName} · ${formatKb(skill.sizeBytes)} · Skill Claude (Mesin Sandbox)`}
                </p>
                {skill.description && (
                  <p className="text-[11px] text-[#8b949e] truncate mt-0.5">
                    {skill.description}
                  </p>
                )}
              </button>

              <div className="flex items-center gap-2 shrink-0">
                {isActive && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#ffd23f]">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Aktif
                  </span>
                )}
                <button
                  type="button"
                  data-testid={`skill-delete-${skill.id}`}
                  aria-label={`Hapus skill ${skill.name}`}
                  disabled={disabled}
                  onClick={() => void onDeleteSkill(skill.id)}
                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#9aa3ad] hover:text-[#f87171] hover:bg-[#2a1517] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}

        {skills.length === 0 && enginePackages.length === 0 && (
          <p className="text-[11px] text-[#8b949e] pt-0.5">
            Belum ada paket tambahan. Semua paket tersimpan aman secara lokal di IndexedDB browser Anda.
          </p>
        )}
      </div>

      {/* Security confirmation modal before saving untrusted engine/skill code */}
      {pendingUpload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="skill-trust-title"
          data-testid="skill-trust-modal"
        >
          <div className="w-full max-w-md rounded-xl bg-[#181b20] border border-[#614a1e] shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-5 py-4 border-b border-[#262b31] bg-[#221c12]">
              <ShieldAlert className="w-5 h-5 text-[#facc15] shrink-0" aria-hidden="true" />
              <h3 id="skill-trust-title" className="text-sm font-semibold text-[#fef3c7]">
                {pendingUpload.kind === 'engine-v1'
                  ? 'Konfirmasi Paket Mesin Baru'
                  : 'Peringatan Keamanan Skill'}
              </h3>
            </div>

            <div className="p-5 space-y-3 text-xs text-[#d1d5db] leading-relaxed">
              {pendingUpload.kind === 'engine-v1' ? (
                <>
                  <p>
                    Paket <strong className="text-[#f3f4f6]">{pendingUpload.pkg.name}</strong> ({pendingUpload.pkg.fileName}) menggunakan format standar{' '}
                    <strong className="text-[#bae6fd]">manifest.json v{pendingUpload.pkg.manifest.versi}</strong>{' '}
                    ({pendingUpload.pkg.manifest.lebar}×{pendingUpload.pkg.manifest.tinggi} · {pendingUpload.pkg.manifest.fps} FPS).
                  </p>
                  <p className="text-[#9aa3ad]">
                    Modul <span className="font-mono text-[#e5e7eb]">{pendingUpload.pkg.manifest.mesin}</span>{' '}
                    dijalankan di dalam <span className="font-mono text-[#e5e7eb]">iframe sandbox=&quot;allow-scripts&quot;</span> tanpa origin maupun akses jaringan. API:{' '}
                    <span className="font-mono text-[#e5e7eb]">{pendingUpload.pkg.manifest.api.join(', ')}</span>.
                  </p>
                </>
              ) : pendingUpload.skill.kind === 'prompt' ? (
                <>
                  <p>
                    Skill Claude <strong className="text-[#f3f4f6]">{pendingUpload.skill.name}</strong> ({pendingUpload.skill.fileName}) berisi <strong className="text-[#fde68a]">instruksi SKILL.md</strong> tanpa kode JavaScript.
                  </p>
                  <p className="text-[#9aa3ad]">
                    Instruksi ini akan dipasangkan dengan Mesin Bawaan (WebGL2) dan otomatis dipakai saat membuat naskah/JSON dengan AI. Semua data tersimpan lokal di browser Anda.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Skill <strong className="text-[#f3f4f6]">{pendingUpload.skill.name}</strong> ({pendingUpload.skill.fileName}) berisi <strong className="text-[#fde68a]">kode JavaScript</strong> yang akan dieksekusi di browser.
                  </p>
                  <p className="text-[#9aa3ad]">
                    Kode <span className="font-mono text-[#e5e7eb]">engine.js</span> dijalankan di dalam <span className="font-mono text-[#e5e7eb]">iframe sandbox=&quot;allow-scripts&quot;</span> tanpa akses origin maupun jaringan. Tetap hanya unggah skill dari sumber yang Anda percaya.
                  </p>
                </>
              )}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#262b31]">
                <button
                  type="button"
                  data-testid="skill-trust-cancel"
                  disabled={isSaving}
                  onClick={() => setPendingUpload(null)}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#d1d5db] hover:bg-[#272c34] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  data-testid="skill-trust-confirm"
                  disabled={isSaving}
                  onClick={() => void handleConfirmSave()}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#ffd23f] text-[#1c1408] text-xs font-semibold hover:bg-[#ffdc66] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSaving ? 'Menyimpan...' : 'Saya percaya & Simpan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Format documentation viewer modal for v1 engine packages */}
      {formatDocPkg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="format-doc-title"
          data-testid="engine-format-modal"
        >
          <div className="w-full max-w-2xl max-h-[80dvh] flex flex-col rounded-xl bg-[#181b20] border border-[#2c323b] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#262b31]">
              <div className="min-w-0">
                <h3 id="format-doc-title" className="text-sm font-semibold text-[#f3f4f6] truncate">
                  Dokumentasi Format — {formatDocPkg.name}
                </h3>
                <p className="text-[11px] font-mono text-[#8b949e] truncate">
                  {formatDocPkg.manifest.format}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormatDocPkg(null)}
                aria-label="Tutup dokumentasi"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#9aa3ad] hover:text-[#f3f4f6] hover:bg-[#262b33] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <pre className="p-5 overflow-y-auto text-xs leading-relaxed text-[#d1d5db] whitespace-pre-wrap font-mono">
              {formatDocPkg.formatMd}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}

