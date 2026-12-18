import type { AppState } from '../state/store';
import { demoProfile } from './demo';

/** 기기에 저장하는 형식의 버전. 형식이 바뀌면 올리고 parseSnapshot에 이전(migration) 규칙을 둔다. */
export const SNAPSHOT_VERSION = 2;

export const PERSISTED_KEYS = ['txs', 'caps', 'learned', 'capHistory', 'minusBalance', 'minusHistory', 'repayments', 'profile', 'onboarded'] as const;
export type Persisted = Pick<AppState, (typeof PERSISTED_KEYS)[number]>;
export type Snapshot = { v: number; savedAt: number; data: Persisted };

export function toSnapshot(s: Persisted, savedAt: number): Snapshot {
  const data = {} as Record<string, unknown>;
  for (const k of PERSISTED_KEYS) data[k] = s[k];
  return { v: SNAPSHOT_VERSION, savedAt, data: data as Persisted };
}

export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const isArr = (x: unknown): x is unknown[] => Array.isArray(x);

export const isProfile = (p: unknown): boolean => isObj(p) && (p.mode === 'demo' || p.mode === 'real')
  && typeof p.retireMonth === 'string' && typeof p.resumeMonth === 'string'
  && Number.isInteger(p.savingsTarget) && Number.isInteger(p.actualMonthly) && Number.isInteger(p.openingDebt)
  && isObj(p.allocation) && isObj(p.minus) && Number.isInteger(p.minus.limit) && isArr(p.loans) && isArr(p.properties)
  && p.loans.every((l) => isObj(l) && typeof l.id === 'string' && Number.isInteger(l.balance));

export const isTxList = (x: unknown): boolean => isArr(x)
  && x.every((t) => isObj(t) && typeof t.id === 'string' && Number.isInteger(t.amount) && typeof t.occurredAt === 'number' && typeof t.status === 'string');

/** 읽은 저장본을 검사한다. 모양이 틀리거나 모르는 버전이면 null(덮어쓰지 말 것). v1은 데모 프로필로 이전. */
export function parseSnapshot(raw: unknown): Persisted | null {
  if (!isObj(raw) || !isObj(raw.data)) return null;
  let d = raw.data;
  if (raw.v === 1) d = { ...d, profile: demoProfile, onboarded: true };
  else if (raw.v !== SNAPSHOT_VERSION) return null;
  if (!isArr(d.txs) || !isArr(d.caps) || !isArr(d.learned) || !isArr(d.capHistory) || !isArr(d.minusHistory) || !isArr(d.repayments)) return null;
  if (typeof d.minusBalance !== 'number' || !Number.isInteger(d.minusBalance)) return null;
  if (typeof d.onboarded !== 'boolean' || !isProfile(d.profile)) return null;
  if (!isTxList(d.txs)) return null;
  return d as unknown as Persisted;
}
