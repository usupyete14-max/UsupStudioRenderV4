import type { SkillPackage } from './skillPackage';

const DB_NAME = 'studio_cerita_skills_db';
const DB_VERSION = 1;
const STORE_NAME = 'skills';

function openSkillsDb(): Promise<IDBDatabase> {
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
    req.onerror = () => reject(req.error ?? new Error('Gagal membuka IndexedDB.'));
  });
}

export async function listStoredSkills(): Promise<SkillPackage[]> {
  const db = await openSkillsDb();
  try {
    return await new Promise<SkillPackage[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as SkillPackage[]) ?? [];
        items.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error ?? new Error('Gagal membaca daftar skill.'));
    });
  } finally {
    db.close();
  }
}

export async function saveStoredSkill(skill: SkillPackage): Promise<void> {
  const db = await openSkillsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(skill);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Gagal menyimpan skill ke IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteStoredSkill(skillId: string): Promise<void> {
  const db = await openSkillsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(skillId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Gagal menghapus skill dari IndexedDB.'));
    });
  } finally {
    db.close();
  }
}
