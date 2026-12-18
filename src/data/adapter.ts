/**
 * 기기 저장소 어댑터. 브라우저·데모는 IndexedDB, 안드로이드 앱은 같은 모양의 SQLite 어댑터로 바꾼다.
 * 데이터는 이 기기 밖으로 나가지 않는다.
 */
export type DataAdapter = {
  load(): Promise<unknown>;
  save(value: unknown): Promise<void>;
  clear(): Promise<void>;
};

/** 테스트용 메모리 저장소. */
export function memoryAdapter(initial: unknown = null): DataAdapter {
  let v: unknown = initial === null ? null : structuredClone(initial);
  return {
    load: async () => (v === null ? null : structuredClone(v)),
    save: async (x) => { v = structuredClone(x); },
    clear: async () => { v = null; },
  };
}

const STORE = 'kv';
const KEY = 'state';

export function indexedDbAdapter(dbName = 'budget-app'): DataAdapter {
  let dbp: Promise<IDBDatabase> | null = null;
  const open = () => (dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbp = null; reject(req.error); };
  }));
  const run = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    load: async () => (await run('readonly', (s) => s.get(KEY))) ?? null,
    save: async (x) => { await run('readwrite', (s) => s.put(x, KEY)); },
    clear: async () => { await run('readwrite', (s) => s.delete(KEY)); },
  };
}
