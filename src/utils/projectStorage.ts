export type StudioUiMode = 'mobile' | 'desktop';
export type MobileNavTab = 'prompt' | 'naskah' | 'pratinjau' | 'proyek';

export const UI_MODE_STORAGE_KEY = 'studio_cerita_ui_mode_v1';
export const ACTIVE_PROJECT_STORAGE_KEY = 'studio_cerita_active_project_v1';
export const PROJECT_BACKUP_FORMAT = 'studio-cerita-proyek-v1';

const DB_NAME = 'studio_cerita_projects_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

export interface ProjectPart {
  id: string;
  number: number;
  title: string;
  script: string;
  storyJson: string;
  updatedAt: number;
}

export interface ProjectSkillArchive {
  id: string;
  name: string;
  fileName: string;
  zipBase64: string;
  sizeBytes: number;
  updatedAt: number;
}

export interface StudioProject {
  id: string;
  title: string;
  idea: string;
  genre: string;
  style: string;
  durationSeconds: number;
  targetParts: number;
  parts: ProjectPart[];
  activePartId: string;
  skill: ProjectSkillArchive | null;
  builtinEngineId?: 'webgl2' | 'kartun2d';
  createdAt: number;
  updatedAt: number;
}

export interface ProjectBackupFile {
  format: typeof PROJECT_BACKUP_FORMAT;
  exportedAt: number;
  project: StudioProject;
}

// ---------- UI Mode persistence (localStorage) ----------

export function loadSavedUiMode(storage?: Pick<Storage, 'getItem'> | null): StudioUiMode | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return null;
    const raw = store.getItem(UI_MODE_STORAGE_KEY);
    if (raw === 'mobile' || raw === 'desktop') return raw;
    return null;
  } catch {
    return null;
  }
}

export function saveUiMode(
  mode: StudioUiMode,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(UI_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function loadSavedActiveProjectId(storage?: Pick<Storage, 'getItem'> | null): string | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    const val = store?.getItem(ACTIVE_PROJECT_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveActiveProjectId(
  projectId: string | null,
  storage?: Pick<Storage, 'setItem' | 'removeItem'> | null,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    if (projectId) store.setItem(ACTIVE_PROJECT_STORAGE_KEY, projectId);
    else store.removeItem(ACTIVE_PROJECT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// ---------- Pure project builders & transforms ----------

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createProjectPart(
  number: number,
  options?: { title?: string; script?: string; storyJson?: string; now?: number },
): ProjectPart {
  const now = options?.now ?? Date.now();
  return {
    id: generateId('part'),
    number,
    title: options?.title?.trim() || `Part ${number}`,
    script: options?.script ?? '',
    storyJson: options?.storyJson ?? '',
    updatedAt: now,
  };
}

export function createNewProject(options: {
  title: string;
  idea?: string;
  initialScript?: string;
  initialStoryJson?: string;
  genre?: string;
  style?: string;
  durationSeconds?: number;
  targetParts?: number;
  skill?: ProjectSkillArchive | null;
  builtinEngineId?: 'webgl2' | 'kartun2d';
  now?: number;
}): StudioProject {
  const now = options.now ?? Date.now();
  const part1 = createProjectPart(1, {
    title: 'Part 1',
    script: options.initialScript ?? '',
    storyJson: options.initialStoryJson ?? '',
    now,
  });
  return {
    id: generateId('proj'),
    title: options.title.trim() || 'Proyek Baru',
    idea: (options.idea ?? '').trim(),
    genre: (options.genre ?? '').trim(),
    style: (options.style ?? '').trim(),
    durationSeconds:
      typeof options.durationSeconds === 'number' && options.durationSeconds > 0
        ? Math.round(options.durationSeconds)
        : 30,
    targetParts:
      typeof options.targetParts === 'number' && options.targetParts >= 1
        ? Math.round(options.targetParts)
        : 1,
    parts: [part1],
    activePartId: part1.id,
    skill: options.skill ? { ...options.skill } : null,
    ...(options.builtinEngineId ? { builtinEngineId: options.builtinEngineId } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

export function renameProject(
  project: StudioProject,
  nextTitle: string,
  now = Date.now(),
): StudioProject {
  const clean = nextTitle.trim();
  if (!clean) return project;
  return {
    ...project,
    title: clean,
    updatedAt: now,
  };
}

export function duplicateProject(
  source: StudioProject,
  now = Date.now(),
): StudioProject {
  const newParts = source.parts.map((p, idx) => ({
    ...p,
    id: generateId('part'),
    number: idx + 1,
    updatedAt: now,
  }));
  const sourceActiveIdx = Math.max(
    0,
    source.parts.findIndex((p) => p.id === source.activePartId),
  );
  const activePartId = newParts[sourceActiveIdx]?.id ?? newParts[0].id;
  return {
    ...source,
    id: generateId('proj'),
    title: `${source.title} (Salinan)`,
    parts: newParts,
    activePartId,
    skill: source.skill ? { ...source.skill, updatedAt: now } : null,
    createdAt: now,
    updatedAt: now,
  };
}

export function addPartToProject(
  project: StudioProject,
  options?: { title?: string; script?: string; storyJson?: string; now?: number },
): StudioProject {
  const now = options?.now ?? Date.now();
  const nextNumber = project.parts.length + 1;
  const newPart = createProjectPart(nextNumber, { ...options, now });
  return {
    ...project,
    parts: [...project.parts, newPart],
    activePartId: newPart.id,
    targetParts: Math.max(project.targetParts, nextNumber),
    updatedAt: now,
  };
}

export function deletePartFromProject(
  project: StudioProject,
  partId: string,
  now = Date.now(),
): StudioProject {
  if (project.parts.length <= 1) return project;
  const remaining = project.parts
    .filter((p) => p.id !== partId)
    .map((p, idx) => ({
      ...p,
      number: idx + 1,
      title: /^Part\s+\d+$/i.test(p.title.trim()) ? `Part ${idx + 1}` : p.title,
    }));
  if (remaining.length === project.parts.length) return project;
  const nextActiveId =
    project.activePartId === partId ? remaining[0].id : project.activePartId;
  return {
    ...project,
    parts: remaining,
    activePartId: nextActiveId,
    updatedAt: now,
  };
}

export function updatePartInProject(
  project: StudioProject,
  partId: string,
  patch: Partial<Pick<ProjectPart, 'title' | 'script' | 'storyJson'>>,
  now = Date.now(),
): StudioProject {
  let changed = false;
  const nextParts = project.parts.map((p) => {
    if (p.id !== partId) return p;
    const nextTitle = patch.title !== undefined ? patch.title : p.title;
    const nextScript = patch.script !== undefined ? patch.script : p.script;
    const nextStoryJson = patch.storyJson !== undefined ? patch.storyJson : p.storyJson;
    if (nextTitle === p.title && nextScript === p.script && nextStoryJson === p.storyJson) {
      return p;
    }
    changed = true;
    return {
      ...p,
      title: nextTitle,
      script: nextScript,
      storyJson: nextStoryJson,
      updatedAt: now,
    };
  });
  if (!changed) return project;
  return {
    ...project,
    parts: nextParts,
    updatedAt: now,
  };
}

export function getActivePart(project: StudioProject): ProjectPart {
  return project.parts.find((p) => p.id === project.activePartId) ?? project.parts[0];
}

// ---------- Base64 binary helpers for zip skill archive ----------

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// ---------- Single-file backup export & import ----------

export function sanitizeFileSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'proyek-studio-cerita';
}

export function serializeProjectBackup(
  project: StudioProject,
  exportedAt = Date.now(),
): string {
  const payload: ProjectBackupFile = {
    format: PROJECT_BACKUP_FORMAT,
    exportedAt,
    project,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseProjectBackupJson(
  rawText: string,
  options?: { assignNewIds?: boolean; now?: number },
): { ok: true; project: StudioProject } | { ok: false; message: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, message: 'File cadangan bukan JSON yang valid.' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, message: 'Struktur file cadangan proyek tidak valid.' };
  }

  const root = parsed as Record<string, unknown>;
  const rawProject =
    root.format === PROJECT_BACKUP_FORMAT &&
    typeof root.project === 'object' &&
    root.project !== null &&
    !Array.isArray(root.project)
      ? (root.project as Record<string, unknown>)
      : root;

  if (typeof rawProject.title !== 'string' || !rawProject.title.trim()) {
    return { ok: false, message: 'File proyek tidak memiliki judul yang valid.' };
  }
  if (!Array.isArray(rawProject.parts) || rawProject.parts.length === 0) {
    return { ok: false, message: 'File proyek tidak memiliki daftar part yang valid.' };
  }

  const now = options?.now ?? Date.now();
  const assignNewIds = Boolean(options?.assignNewIds);

  const parts: ProjectPart[] = [];
  for (let i = 0; i < rawProject.parts.length; i++) {
    const item = rawProject.parts[i];
    if (typeof item !== 'object' || item === null) continue;
    const p = item as Record<string, unknown>;
    const rawId = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : generateId('part');
    parts.push({
      id: assignNewIds ? generateId('part') : rawId,
      number: parts.length + 1,
      title:
        typeof p.title === 'string' && p.title.trim()
          ? p.title.trim()
          : `Part ${parts.length + 1}`,
      script: typeof p.script === 'string' ? p.script : '',
      storyJson: typeof p.storyJson === 'string' ? p.storyJson : '',
      updatedAt:
        typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : now,
    });
  }

  if (parts.length === 0) {
    return { ok: false, message: 'Semua part di file cadangan rusak atau kosong.' };
  }

  let skill: ProjectSkillArchive | null = null;
  if (typeof rawProject.skill === 'object' && rawProject.skill !== null) {
    const s = rawProject.skill as Record<string, unknown>;
    if (typeof s.zipBase64 === 'string' && s.zipBase64.trim()) {
      skill = {
        id:
          assignNewIds || typeof s.id !== 'string' || !s.id.trim()
            ? generateId('skill')
            : s.id.trim(),
        name:
          typeof s.name === 'string' && s.name.trim() ? s.name.trim() : 'Skill Proyek',
        fileName:
          typeof s.fileName === 'string' && s.fileName.trim() ? s.fileName.trim() : 'skill.zip',
        zipBase64: s.zipBase64.trim(),
        sizeBytes:
          typeof s.sizeBytes === 'number' && Number.isFinite(s.sizeBytes) && s.sizeBytes >= 0
            ? s.sizeBytes
            : 0,
        updatedAt:
          typeof s.updatedAt === 'number' && Number.isFinite(s.updatedAt) ? s.updatedAt : now,
      };
    }
  }

  const origActiveId = typeof rawProject.activePartId === 'string' ? rawProject.activePartId : '';
  const matchedActive = !assignNewIds && parts.find((p) => p.id === origActiveId);

  const project: StudioProject = {
    id:
      assignNewIds || typeof rawProject.id !== 'string' || !rawProject.id.trim()
        ? generateId('proj')
        : rawProject.id.trim(),
    title: rawProject.title.trim(),
    idea: typeof rawProject.idea === 'string' ? rawProject.idea : '',
    genre: typeof rawProject.genre === 'string' ? rawProject.genre : '',
    style: typeof rawProject.style === 'string' ? rawProject.style : '',
    durationSeconds:
      typeof rawProject.durationSeconds === 'number' && rawProject.durationSeconds > 0
        ? Math.round(rawProject.durationSeconds)
        : 30,
    targetParts:
      typeof rawProject.targetParts === 'number' && rawProject.targetParts >= 1
        ? Math.max(Math.round(rawProject.targetParts), parts.length)
        : parts.length,
    parts,
    activePartId: matchedActive ? matchedActive.id : parts[0].id,
    skill,
    createdAt:
      typeof rawProject.createdAt === 'number' && Number.isFinite(rawProject.createdAt)
        ? rawProject.createdAt
        : now,
    updatedAt: now,
  };

  return { ok: true, project };
}

export function formatRelativeTimeId(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 10) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  try {
    return new Date(timestamp).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

// ---------- IndexedDB persistence ----------

function openProjectsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Gagal membuka IndexedDB proyek.'));
  });
}

export async function listStoredProjects(): Promise<StudioProject[]> {
  const db = await openProjectsDb();
  try {
    return await new Promise<StudioProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as StudioProject[]) ?? [];
        items.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error ?? new Error('Gagal membaca daftar proyek.'));
    });
  } finally {
    db.close();
  }
}

export async function saveStoredProject(project: StudioProject): Promise<void> {
  const db = await openProjectsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Gagal menyimpan proyek ke IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteStoredProject(projectId: string): Promise<void> {
  const db = await openProjectsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Gagal menghapus proyek dari IndexedDB.'));
    });
  } finally {
    db.close();
  }
}
