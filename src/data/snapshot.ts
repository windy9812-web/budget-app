import type { AppState } from '../state/store';

/** 기기에 저장하는 형식의 버전. 형식이 바뀌면 올리고 parseSnapshot에 이전(migration) 규칙을 둔다. */
export const SNAPSHOT_VERSION = 1;

export const PERSISTED_KEYS = ['txs', 'caps', 'learned', 'capHistory', 'minusBalance', 'minusHistory', 'repayments'] as const;
export type Persisted = Pick<AppState, (typeof PERSISTED_KEYS)[number]>;
export type Snapshot = { v: number; savedAt: number; data: Persisted };

export function toSnapshot(s: Persisted, savedAt: number): Snapshot {
  const data = {} as Record<string, unknown>;
  for (const k of PERSISTED_KEYS) data[k] = s[k];
  return { v: SNAPSHOT_VERSION, savedAt, data: data as Persisted };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isArr = (x: unknown): x is unknown[] => Array.isArray(x);

/** 읽은 저장본을 검사한다. 모양이 틀리거나 모르는 버전이면 null(덮어쓰지 말 것). */
export function parseSnapshot(raw: unknown): Persisted | null {
  if (!isObj(raw) || raw.v !== SNAPSHOT_VERSION || !isObj(raw.data)) return null;
  const d = raw.data;
  if (!isArr(d.txs) || !isArr(d.caps) || !isArr(d.learned) || !isArr(d.capHistory) || !isArr(d.minusHistory) || !isArr(d.repayments)) return null;
  if (typeof d.minusBalance !== 'number' || !Number.isInteger(d.minusBalance)) return null;
  if (!d.txs.every((t) => isObj(t) && typeof t.id === 'string' && Number.isInteger(t.amount) && typeof t.occurredAt === 'number')) return null;
  return d as unknown as Persisted;
}
