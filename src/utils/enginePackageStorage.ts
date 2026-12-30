import type { EnginePackageV1 } from './enginePackage';

const DB_NAME = 'studio_cerita_engine_packages_db';
const DB_VERSION = 1;
const STORE_NAME = 'engine_packages';

function openEnginePackagesDb(): Promise<IDBDatabase> {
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
    req.onerror = () =>
      reject(req.error ?? new Error('Gagal membuka IndexedDB paket mesin.'));
  });
}

export async function listStoredEnginePackages(): Promise<EnginePackageV1[]> {
  const db = await openEnginePackagesDb();
  try {
    return await new Promise<EnginePackageV1[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as EnginePackageV1[]) ?? [];
        items.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        resolve(items);
      };
      req.onerror = () =>
        reject(req.error ?? new Error('Gagal membaca daftar paket mesin.'));
    });
  } finally {
    db.close();
  }
}

export async function saveStoredEnginePackage(pkg: EnginePackageV1): Promise<void> {
  const db = await openEnginePackagesDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(pkg);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Gagal menyimpan paket mesin ke IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteStoredEnginePackage(packageId: string): Promise<void> {
  const db = await openEnginePackagesDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(packageId);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Gagal menghapus paket mesin dari IndexedDB.'));
    });
  } finally {
    db.close();
  }
}
