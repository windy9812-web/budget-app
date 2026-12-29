import type { AppState } from '../state/store';
import { demoProfile } from './demo';
import { taxCategory } from '../domain/classify/tax-rules';
import { normalizeSmsText } from '../domain/sms/common';
import { parseSamsungCard } from '../domain/sms/parse-samsung-card';
import { parseWooriCard } from '../domain/sms/parse-woori-card';
import { isSmsSettings } from '../domain/sms-settings';

/** 기기에 저장하는 형식의 버전. 형식이 바뀌면 올리고 parseSnapshot에 이전(migration) 규칙을 둔다. */
export const SNAPSHOT_VERSION = 4;

export const PERSISTED_KEYS = ['txs', 'caps', 'learned', 'capHistory', 'minusBalance', 'minusHistory', 'repayments', 'profile', 'onboarded', 'smsSettings', 'smsLastReadAt'] as const;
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

/** 이름이 바뀐 중분류(사용자 결정): 저장본·가져오기 파일을 읽을 때 새 이름으로 바꾼다. */
export const L2_RENAMES: Readonly<Record<string, string>> = { 주유: '차량' };
export function renameL2<T>(xs: T[]): T[] {
  return xs.map((x) => {
    const l2 = isObj(x) ? x.l2 : undefined;
    return typeof l2 === 'string' && L2_RENAMES[l2] ? { ...x, l2: L2_RENAMES[l2] } : x;
  });
}

/**
 * v2 → v3(한 번만): 세금&범칙금 자동 분류가 생기기 전에 저장된 문자 거래 중 세금·범칙금으로 보이는 것을 옮긴다.
 * 무시한 거래와 이미 세금인 거래는 그대로 둔다.
 */
export function moveTaxTxs<T>(txs: T[]): T[] {
  return txs.map((t) => {
    if (!isObj(t) || t.source !== 'sms' || t.direction !== 'out' || t.status === 'ignored' || t.l1 === '세금') return t;
    const name = typeof t.merchant === 'string' ? t.merchant : typeof t.counterparty === 'string' ? t.counterparty : '';
    const l2 = taxCategory(name, typeof t.merchant === 'string' ? 'card' : 'bank');
    return l2 ? { ...t, l1: '세금', l2, l3: undefined, status: 'confirmed' } : t;
  });
}

/**
 * 예전 버전이 승인(지출)으로 잘못 저장한 취소 문자를 바로잡는다. 남아 있는 원문을 다시 읽어 취소일 때만 방향을 고치고
 * 분류·무시 상태는 그대로 둔다. 여러 번 해도 결과가 같아 저장본·가져오기 파일을 읽을 때마다 부른다.
 */
export function fixCancelTxs<T>(txs: T[]): T[] {
  return txs.map((t) => {
    if (!isObj(t) || t.kind !== 'card_approval' || typeof t.raw !== 'string' || !t.raw.includes('취소')) return t;
    const input = { sender: '', text: normalizeSmsText(t.raw), receivedAt: t.occurredAt as number };
    const p = t.issuer === 'woori-card' ? parseWooriCard(input) : t.issuer === 'samsung-card' ? parseSamsungCard(input) : undefined;
    return p?.kind === 'card_cancel' ? { ...t, kind: 'card_cancel', direction: 'in', cancel: true } : t;
  });
}

/** 읽은 저장본을 검사한다. 모양이 틀리거나 모르는 버전이면 null(덮어쓰지 말 것). v1은 데모 프로필로 이전. */
export function parseSnapshot(raw: unknown): Persisted | null {
  if (!isObj(raw) || !isObj(raw.data)) return null;
  let d = raw.data;
  if (raw.v === 1) d = { ...d, profile: demoProfile, onboarded: true };
  else if (raw.v !== 2 && raw.v !== 3 && raw.v !== SNAPSHOT_VERSION) return null;
  // v1~v3 → v4: 문자 자동 읽기 설정·마지막 읽은 시각이 생김(없으면 아직 설정 전)
  if (raw.v !== SNAPSHOT_VERSION) d = { ...d, smsSettings: null, smsLastReadAt: 0 };
  if (d.smsSettings !== null && !isSmsSettings(d.smsSettings)) return null;
  if (typeof d.smsLastReadAt !== 'number' || !Number.isFinite(d.smsLastReadAt)) return null;
  if (!isArr(d.txs) || !isArr(d.caps) || !isArr(d.learned) || !isArr(d.capHistory) || !isArr(d.minusHistory) || !isArr(d.repayments)) return null;
  if (typeof d.minusBalance !== 'number' || !Number.isInteger(d.minusBalance)) return null;
  if (typeof d.onboarded !== 'boolean' || !isProfile(d.profile)) return null;
  if (!isTxList(d.txs)) return null;
  if (raw.v === 1 || raw.v === 2) d = { ...d, txs: moveTaxTxs(d.txs as unknown[]) };
  d = { ...d, txs: fixCancelTxs(renameL2(d.txs as unknown[])), caps: renameL2(d.caps as unknown[]), learned: renameL2(d.learned as unknown[]), capHistory: renameL2(d.capHistory as unknown[]) };
  return d as unknown as Persisted;
}
