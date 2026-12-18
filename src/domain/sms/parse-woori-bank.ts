import { parseWon } from '../money';
import { smsLines, smsTime, unknownSms } from './common';
import type { ParsedSms, SmsInput } from './types';

const HEADER = /^우리\s+(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})$/;
const ACCOUNT = /^\*(\d{6})$/;
const MOVE = /^(출금|입금)\s*([\d,]+)원$/;
const BALANCE = /^잔액\s*([\d,]+)원$/;

/** 우리은행(1588-5000): '우리 MM/DD HH:mm' / '*계좌6자리' / '출금|입금 금액원' / 상대방 / '잔액…원'. */
export function parseWooriBank(input: SmsInput): ParsedSms {
  const [head, ...rest] = smsLines(input.text);
  const h = head?.match(HEADER);
  if (!h) return unknownSms(input, 'woori-bank');

  let accountTail: string | undefined;
  let move: RegExpMatchArray | null = null;
  let balance: number | undefined;
  let counterparty: string | undefined;
  for (const line of rest) {
    const a = line.match(ACCOUNT);
    if (a) { accountTail = a[1]; continue; }
    const mv = line.match(MOVE);
    if (mv) { move = mv; continue; }
    const b = line.match(BALANCE);
    if (b) { balance = parseWon(b[1]!); continue; }
    if (move) counterparty ??= line;
  }
  if (!move) return unknownSms(input, 'woori-bank');
  const [m, d, hh, mm] = h.slice(1).map(Number);
  const out = move[1] === '출금';
  return {
    kind: out ? 'bank_withdrawal' : 'bank_deposit',
    issuer: 'woori-bank',
    amount: parseWon(move[2]!),
    direction: out ? 'out' : 'in',
    ...smsTime(input.receivedAt, m, d, hh, mm),
    counterparty,
    accountTail,
    balance,
  };
}
