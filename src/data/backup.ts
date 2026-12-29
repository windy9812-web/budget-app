/**
 * 백업 파일 가져오기. 파일은 사용자가 직접 기기에 넣는다(서버 없음).
 * 형식: { app: 'retire-ledger', v, savedAt, data: { txs?, caps?, profile?, minusBalance?, smsSettings? } }
 */
import type { BudgetCap } from '../domain/summary';
import type { Profile } from '../domain/profile';
import { kstDate } from '../domain/time';
import type { AppTx } from './demo';
import { fixCancelTxs, isArr, isObj, isProfile, isTxList, renameL2 } from './snapshot';
import { isSmsSettings, type SmsSettings } from '../domain/sms-settings';

export const BACKUP_APP = 'retire-ledger';

export type Backup = { savedAt: number; txs?: AppTx[]; caps?: BudgetCap[]; profile?: Profile; minusBalance?: number; smsSettings?: SmsSettings };
/** sms = 문자 자동 분류 설정(없는 파일이면 무시). */
export type ImportParts = { txs: boolean; caps: boolean; profile: boolean; sms?: boolean };

const isCaps = (x: unknown) => isArr(x) && x.every((c) => isObj(c) && typeof c.l1 === 'string' && typeof c.l2 === 'string' && Number.isInteger(c.cap) && (c.cap as number) >= 0);

/** 파일 내용을 검사한다. 앱 표시가 다르거나 손상됐거나 아무 내용도 없으면 null. */
export function parseBackup(raw: unknown): Backup | null {
  if (!isObj(raw) || raw.app !== BACKUP_APP || !isObj(raw.data)) return null;
  const d = raw.data;
  const out: Backup = { savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : 0 };
  if (d.txs !== undefined) { if (!isTxList(d.txs)) return null; out.txs = fixCancelTxs(renameL2(d.txs as AppTx[])); }
  if (d.caps !== undefined) { if (!isCaps(d.caps)) return null; out.caps = renameL2(d.caps as BudgetCap[]); }
  if (d.profile !== undefined) { if (!isProfile(d.profile)) return null; out.profile = d.profile as Profile; }
  if (d.minusBalance !== undefined) { if (!Number.isInteger(d.minusBalance)) return null; out.minusBalance = d.minusBalance as number; }
  if (d.smsSettings !== undefined) { if (!isSmsSettings(d.smsSettings)) return null; out.smsSettings = d.smsSettings; }
  if (!out.txs && !out.caps && !out.profile && !out.smsSettings) return null;
  return out;
}

/** 가져오기 화면에 보여줄 요약. */
export function summarizeBackup(b: Backup) {
  const times = (b.txs ?? []).map((t) => t.occurredAt);
  return {
    txs: b.txs ? { count: b.txs.length, from: times.length ? kstDate(Math.min(...times)).slice(0, 7) : '', to: times.length ? kstDate(Math.max(...times)).slice(0, 7) : '' } : undefined,
    caps: b.caps ? b.caps.length : undefined,
    profile: b.profile ? { retireMonth: b.profile.retireMonth, loans: b.profile.loans.length, properties: b.profile.properties.length } : undefined,
    sms: b.smsSettings ? true : undefined,
  };
}
