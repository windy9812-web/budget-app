import { kstEpoch, kstParts } from '../time';
import type { ParsedSms, SmsInput } from './types';

/** '[Web발신]'·빈 줄 제거 후 줄 목록. */
export function smsLines(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && l !== '[Web발신]');
}

/**
 * 카드 문자 머리글의 동작 낱말. '승인취소'가 '승인'으로 읽히지 않게 **취소 종류를 승인보다 먼저** 둔다
 * (예전에 '우리카드(1234)승인취소'를 승인으로 읽어 취소가 한 번 더 더해졌다).
 */
export const CARD_ACTION = '승인\\s*취소|취소완료|매출\\s*취소|취소|승인|거절|매출접수';
export const isCancelAction = (a: string | undefined) => a !== undefined && a.includes('취소');

export const AMOUNT_LINE = /^([\d,]+)원(?:\s*(?:일시불|\d+개월))?$/;
export const DATETIME_LINE = /^(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})$/;

/** 'MM/DD'에 연도가 없으므로 수신 시각 기준으로 정한다(수신월보다 뒤 달이면 전년). */
export function smsTime(receivedAt: number, m?: number, d?: number, hh?: number, mm?: number): Pick<ParsedSms, 'occurredAt' | 'timeSource'> {
  const r = kstParts(receivedAt);
  if (m === undefined || d === undefined) return { occurredAt: receivedAt, timeSource: 'received' };
  const y = m > r.m ? r.y - 1 : r.y;
  if (hh === undefined || mm === undefined) return { occurredAt: kstEpoch(y, m, d, r.hh, r.mm), timeSource: 'mixed' };
  return { occurredAt: kstEpoch(y, m, d, hh, mm), timeSource: 'sms' };
}

export function unknownSms(input: SmsInput, issuer: ParsedSms['issuer']): ParsedSms {
  return { kind: 'unknown', issuer, amount: 0, direction: 'out', occurredAt: input.receivedAt, timeSource: 'received' };
}

/** 안내 문자(결제 예정 금액·수수료·서비스 변경·빈 본문 등) — 지출 아님, 저장만 하고 무시. */
export function noticeSms(input: SmsInput, issuer: ParsedSms['issuer']): ParsedSms {
  return { kind: 'notice', issuer, amount: 0, direction: 'out', occurredAt: input.receivedAt, timeSource: 'received' };
}

/** 'MM월 DD일 기준' / '(M월D일기준)' — 날짜만 있는 줄. */
export const KO_DATE_LINE = /^\(?(\d{1,2})월\s*(\d{1,2})일\s*기준\)?$/;

/** RCS(채팅+) 카드형 메시지: 본문이 JSON이고 글은 TextView.text 안에 있다(줄바꿈이 '\\n' 글자로 올 때도 있음). */
function rcsText(body: string): string | undefined {
  const t = body.trim();
  if (!t.startsWith('{')) return undefined;
  let o: unknown;
  try { o = JSON.parse(t); } catch { return undefined; }
  const out: string[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== 'object') return;
    const r = v as Record<string, unknown>;
    if (r.widget === 'TextView' && typeof r.text === 'string') out.push(r.text);
    Object.values(r).forEach(walk);
  };
  walk(o);
  return out.join('\n').replace(/\\n/g, '\n');
}

/**
 * 파서에 넘기기 전 본문 정리: RCS JSON → 글, '● 우리카드 이용안내' 같은 머리줄 제거,
 * '[ 취소완료 ]' + 다음 줄 '우리카드(1234)' → '취소완료 우리카드(1234)'.
 */
export function normalizeSmsText(text: string): string {
  const lines = (rcsText(text) ?? text).split(/\r?\n/).map((l) => l.trim());
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (/^●/.test(l)) continue;
    const c = l.match(/^\[\s*(취소완료|승인취소)\s*\]$/);
    if (c && lines[i + 1]) { out.push(`${c[1]} ${lines[i + 1]}`); i++; continue; }
    out.push(l);
  }
  return out.join('\n');
}
