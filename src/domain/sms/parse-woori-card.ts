import { parseWon } from '../money';
import { AMOUNT_LINE, DATETIME_LINE, smsLines, smsTime, unknownSms } from './common';
import type { ParsedSms, SmsInput } from './types';

const HEADER = /^우리(?:카드)?\((\d{4})\)(체크)?(승인|취소|거절)/;
const DATE_ONLY = /^\((\d{1,2})월(\d{1,2})일기준\)$/;

/** 우리카드(1588-9955): 기본형 / 관리비형(날짜 없음) / 기준일형(가맹점이 누적 뒤) / 체크승인. */
export function parseWooriCard(input: SmsInput): ParsedSms {
  const [head, ...rest] = smsLines(input.text);
  const h = head?.match(HEADER);
  if (!h) return unknownSms(input, 'woori-card');

  let amount: number | undefined;
  let merchant: string | undefined;
  let date: number[] | undefined;
  for (const line of rest) {
    if (/님$/.test(line) || /^(누적|잔여한도)/.test(line)) continue;
    const a = line.match(AMOUNT_LINE);
    if (a && amount === undefined) { amount = parseWon(a[1]!); continue; }
    const dt = line.match(DATETIME_LINE);
    if (dt) { date = dt.slice(1).map(Number); continue; }
    const d = line.match(DATE_ONLY);
    if (d) { date = d.slice(1).map(Number); continue; }
    merchant ??= line;
  }
  if (amount === undefined) return unknownSms(input, 'woori-card');

  const action = h[3];
  return {
    kind: action === '승인' ? 'card_approval' : action === '취소' ? 'card_cancel' : 'card_declined',
    issuer: 'woori-card',
    cardTail: h[1],
    cardKind: h[2] ? 'check' : 'credit',
    amount,
    direction: action === '취소' ? 'in' : 'out',
    ...smsTime(input.receivedAt, date?.[0], date?.[1], date?.[2], date?.[3]),
    merchant,
  };
}
