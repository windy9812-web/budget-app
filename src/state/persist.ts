import type { StoreApi } from 'zustand/vanilla';
import type { DataAdapter } from '../data/adapter';
import { parseSnapshot, PERSISTED_KEYS, toSnapshot } from '../data/snapshot';
import { pruneHistory } from '../domain/analysis';
import type { AppState } from './store';

export type HydrateResult = { loaded: boolean; error?: 'corrupt' | 'unavailable' };

/** 기기 저장본을 스토어에 적용한다. 없으면 그대로(데모로 시작). */
export async function hydrate(store: StoreApi<AppState>, db: DataAdapter): Promise<HydrateResult> {
  let raw: unknown;
  try { raw = await db.load(); } catch { return { loaded: false, error: 'unavailable' }; }
  if (raw === null || raw === undefined) return { loaded: false };
  const data = parseSnapshot(raw);
  if (!data) return { loaded: false, error: 'corrupt' };
  store.setState({ ...data, txs: pruneHistory(data.txs, store.getState().today) });
  return { loaded: true };
}

export type PersistStatus = { lastSavedAt: number | null; error: string | null };

/**
 * 저장할 데이터가 바뀌면 잠시 뒤(첫 변경 후 최대 debounceMs) 기기에 저장한다.
 * 저장본이 손상돼 있으면(hydrate가 corrupt) 원본을 지키려고 덮어쓰지 않는다.
 */
export function startPersist(store: StoreApi<AppState>, db: DataAdapter, opts: { debounceMs?: number; blocked?: boolean } = {}) {
  const debounceMs = opts.debounceMs ?? 300;
  let status: PersistStatus = { lastSavedAt: null, error: null };
  const listeners = new Set<() => void>();
  const setStatus = (s: PersistStatus) => { status = s; listeners.forEach((l) => l()); };
  let blocked = opts.blocked ?? false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: Promise<void> = Promise.resolve();
  let dirty = false;

  const write = async () => {
    if (!dirty) return;
    dirty = false;
    if (blocked) { setStatus({ ...status, error: '저장본이 손상돼 저장을 멈췄어요' }); return; }
    const now = Date.now();
    try {
      await db.save(toSnapshot(store.getState(), now));
      setStatus({ lastSavedAt: now, error: null });
    } catch {
      dirty = true;
      setStatus({ ...status, error: '기기에 저장하지 못했어요' });
    }
  };
  const flush = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    pending = pending.then(write);
    return pending;
  };

  // 손상 여부는 처음 한 번 확인(hydrate와 별개로 호출돼도 안전하게).
  const ready = db.load().then((raw) => { if (raw !== null && raw !== undefined && !parseSnapshot(raw)) blocked = true; }, () => {});
  pending = ready;

  const unsub = store.subscribe((s, prev) => {
    if (!PERSISTED_KEYS.some((k) => s[k] !== prev[k])) return;
    dirty = true;
    // 첫 변경 후 debounceMs 안에 저장(연속 변경이 저장을 계속 미루지 않게 타이머를 다시 걸지 않는다)
    if (debounceMs <= 0) void flush();
    else if (!timer) timer = setTimeout(() => { timer = null; void flush(); }, debounceMs);
  });

  return {
    flush,
    status: () => status,
    subscribe: (l: () => void) => { listeners.add(l); return () => listeners.delete(l); },
    stop: () => { unsub(); if (timer) clearTimeout(timer); },
  };
}
export type Persister = ReturnType<typeof startPersist>;
