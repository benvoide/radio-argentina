/** Persistencia local mínima sobre IndexedDB (clave/valor). Sin dependencias. */
const DB_NAME = 'radio-argentina';
const STORE = 'kv';
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbp.catch(() => (dbp = null));
  }
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const r = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(r.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

export const kv = {
  async get<T>(key: string): Promise<T | undefined> {
    try {
      return (await tx('readonly', (s) => s.get(key))) as T | undefined;
    } catch {
      return undefined;
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    try {
      await tx('readwrite', (s) => s.put(value, key));
    } catch {
      /* almacenamiento no disponible (modo privado): la app sigue funcionando */
    }
  },
  async del(key: string): Promise<void> {
    try {
      await tx('readwrite', (s) => s.delete(key));
    } catch {
      /* noop */
    }
  },
  async clear(): Promise<void> {
    try {
      await tx('readwrite', (s) => s.clear());
    } catch {
      /* noop */
    }
  },
};

export const KEYS = {
  manifest: 'data:manifest',
  stations: 'data:stations',
  status: 'data:status',
  caps: 'data:caps',
  formats: 'data:formats',
  favorites: 'user:favorites',
  history: 'user:history',
  settings: 'user:settings',
  filters: 'user:filters',
  lastStation: 'user:lastStation',
  volume: 'user:volume',
} as const;
