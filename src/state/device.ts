import { useSyncExternalStore } from 'react';
import { indexedDbAdapter, type DataAdapter } from '../data/adapter';
import { hydrate, startPersist, type HydrateResult, type Persister, type PersistStatus } from './persist';
import { appStore } from './store';

/** 이 기기 저장소 연결 상태(설정 탭에서 보여준다). */
type DeviceInfo = { hydrate: HydrateResult; persisted: boolean | null };

let db: DataAdapter | null = null;
let persister: Persister | null = null;
let info: DeviceInfo = { hydrate: { loaded: false }, persisted: null };

/** 화면을 그리기 전에 불러오고 자동 저장을 켠다. 실패해도 앱은 뜬다. */
export async function initDeviceStorage(): Promise<void> {
  try {
    if (typeof indexedDB === 'undefined') { info = { ...info, hydrate: { loaded: false, error: 'unavailable' } }; return; }
    db = indexedDbAdapter();
    const h = await hydrate(appStore, db);
    // 바꾸는 즉시 저장(앱을 바로 닫아도 남게). 연속 변경은 한 번에 묶인다.
    persister = startPersist(appStore, db, { debounceMs: 0, blocked: h.error === 'corrupt' });
    info = { ...info, hydrate: h };
    // 브라우저가 공간이 부족할 때 자동으로 지우지 않게 요청
    const persisted = await navigator.storage?.persist?.().catch(() => false);
    info = { ...info, persisted: persisted ?? null };
    const flushNow = () => { void persister?.flush(); };
    addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
  } catch {
    info = { ...info, hydrate: { loaded: false, error: 'unavailable' } };
  }
}

const noop = () => () => {};
const EMPTY: PersistStatus = { lastSavedAt: null, error: null };
export function usePersistStatus(): PersistStatus {
  return useSyncExternalStore(persister?.subscribe ?? noop, () => persister?.status() ?? EMPTY);
}
export const deviceInfo = () => info;

/** 이 기기에 저장된 내용을 지우고 처음(데모) 상태로 다시 연다. */
export async function resetDeviceData(): Promise<void> {
  persister?.stop();
  await db?.clear();
  location.reload();
}
