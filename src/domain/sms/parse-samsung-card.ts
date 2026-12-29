import { parseWon } from '../money';
import { AMOUNT_LINE, CARD_ACTION, isCancelAction, smsLines, smsTime, unknownSms } from './common';
import type { ParsedSms, SmsInput } from './types';

const HEADER = new RegExp(`^삼성(?:카드)?(\\d{4})\\s*(${CARD_ACTION})`);
const CORP = /^삼성법인/;
const DATETIME_MERCHANT = /^(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})\s+(.+)$/;

/** 삼성카드(1588-8900): 개인 승인/취소, 법인(무시), 포인트 등 안내(무시). */
export function parseSamsungCard(input: SmsInput): ParsedSms {
  const lines = smsLines(input.text);
  const [head, ...rest] = lines;
  const h = head?.match(HEADER);
  const corp = head !== undefined && CORP.test(head);
  if (!h && !corp) {
    if (lines.some((l) => /포인트|\[삼성카드\]/.test(l))) {
      return { ...unknownSms(input, 'samsung-card'), kind: 'notice' };
    }
    return unknownSms(input, 'samsung-card');
  }

  let amount: number | undefined;
  let m: RegExpMatchArray | null = null;
  for (const line of rest) {
    const a = line.match(AMOUNT_LINE);
    if (a && amount === undefined) { amount = parseWon(a[1]!); continue; }
    m ??= line.match(DATETIME_MERCHANT);
  }
  if (amount === undefined) return unknownSms(input, 'samsung-card');
  const [mo, d, hh, mm] = m ? m.slice(1, 5).map(Number) : [];
  const cancel = isCancelAction(h?.[2]);
  return {
    kind: corp ? 'corporate_card' : cancel ? 'card_cancel' : 'card_approval',
    issuer: 'samsung-card',
    cardTail: h?.[1],
    cardKind: 'credit',
    amount,
    direction: cancel ? 'in' : 'out',
    ...smsTime(input.receivedAt, mo, d, hh, mm),
    merchant: m?.[5],
  };
}
