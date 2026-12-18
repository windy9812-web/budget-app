import { kstEpoch, kstParts } from '../time';
import type { ParsedSms, SmsInput } from './types';

/** '[Web발신]'·빈 줄 제거 후 줄 목록. */
export function smsLines(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && l !== '[Web발신]');
}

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
