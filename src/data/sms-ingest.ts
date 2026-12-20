/**
 * 폰에서 읽은 새 문자 → 앱 거래. 순수 함수(기기 접근은 src/state/sms-device.ts).
 * - 같은 문자(수신 시각 + 본문)는 두 번 넣지 않는다. 가져오기 파일로 넣은 거래(id `sms-<수신시각>-…`)와도 겹치지 않게.
 * - 안내·본인 이체·법인카드 등 무시할 문자는 넣지 않는다(가져오기 파일과 같은 규칙).
 */
import type { LearnedRule } from '../domain/classify/merchant-rules';
import type { DomainConfig } from '../domain/config';
import { processSms } from '../domain/sms/route';
import type { SmsInput } from '../domain/sms/types';
import type { AppTx } from './demo';

const DAY = 86_400_000;

/** 문자 하나를 가리키는 열쇠. 본문 앞뒤 공백·줄바꿈 차이는 무시. */
export const smsKey = (receivedAt: number, text: string) => `${receivedAt}|${text.replace(/\s+/g, ' ').trim()}`;

/** 짧은 해시(거래 id용). */
function hash(s: string): string {
  let h = 2_166_136_261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16_777_619); }
  return (h >>> 0).toString(36);
}

/** 거래 id에 적힌 수신 시각(`sms-<ms>-…`). 없으면 undefined. */
export function receivedAtOf(t: Pick<AppTx, 'id'>): number | undefined {
  const m = /^sms-(\d{12,})-/.exec(t.id);
  return m ? Number(m[1]) : undefined;
}

/**
 * 어디서부터 읽을지(ms). 마지막으로 읽은 시각과 이미 있는 문자 거래 중 늦은 쪽에서 하루 겹치게(중복은 smsKey로 거름).
 * 아무 기록도 없으면 지난 예산 월부터 볼 수 있게 45일 전.
 */
export function syncSince(txs: AppTx[], lastReadAt: number, now: number): number {
  let latest = lastReadAt;
  for (const t of txs) {
    if (t.source !== 'sms') continue;
    const r = receivedAtOf(t);
    if (r !== undefined && r > latest) latest = r;
  }
  return latest > 0 ? Math.min(latest, now) - DAY : now - 45 * DAY;
}

export type IngestResult = { added: AppTx[]; ignored: number; duplicate: number; readAt: number };

export function ingestSms(msgs: SmsInput[], txs: AppTx[], cfg: DomainConfig, learned: LearnedRule[], now: number): IngestResult {
  const seen = new Set<string>();
  for (const t of txs) {
    const r = receivedAtOf(t);
    if (t.source === 'sms' && r !== undefined && t.raw !== undefined) seen.add(smsKey(r, t.raw));
  }
  const added: AppTx[] = [];
  let ignored = 0;
  let duplicate = 0;
  let readAt = 0;
  for (const s of [...msgs].sort((a, b) => a.receivedAt - b.receivedAt)) {
    readAt = Math.max(readAt, s.receivedAt);
    const key = smsKey(s.receivedAt, s.text);
    if (seen.has(key)) { duplicate++; continue; }
    seen.add(key);
    const p = processSms(s, cfg, { learned });
    if (p.status === 'ignored') { ignored++; continue; }
    added.push({ ...p, id: `sms-${s.receivedAt}-${hash(key)}`, source: 'sms', raw: s.text, cancel: p.kind === 'card_cancel' });
  }
  return { added, ignored, duplicate, readAt: Math.min(readAt, now) };
}
