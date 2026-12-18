import { parseWon } from '../money';
import { noticeSms, smsLines, smsTime, unknownSms } from './common';
import type { ParsedSms, SmsInput } from './types';

const HEADER = /^우리\s+(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})$/;
const ACCOUNT = /^\*(\d{6})$/;
const MOVE = /^(출금|입금)\s*([\d,]+)원$/;
const BALANCE = /^잔액\s*([\d,]+)원$/;
/** 한 줄 형식: '[우리은행] *123456 MM/DD HH:mm 인터넷뱅킹 출금 N원 상대방' (계좌는 '0000*01'처럼 올 수도 있음) */
const ONE_LINE = /^\[우리은행\]\s*(\S+)\s+(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})\s+(?:.+?\s+)?(출금|입금)\s+([\d,]+)원\s*(.*)$/;
/** 수수료 예정·서비스 변경 등 안내 */
const NOTICE = /출금예정|서비스|통지|고객님|본인신청/;

/** 우리은행(1588-5000): '우리 MM/DD HH:mm' / '*계좌6자리' / '출금|입금 금액원' / 상대방 / '잔액…원'. */
export function parseWooriBank(input: SmsInput): ParsedSms {
  const lines = smsLines(input.text);
  if (lines.length === 0) return noticeSms(input, 'woori-bank');
  const one = lines.length === 1 ? lines[0]!.match(ONE_LINE) : null;
  if (one) {
    const [, acct, m, d, hh, mm, dir, amt, cp] = one;
    const out = dir === '출금';
    return {
      kind: out ? 'bank_withdrawal' : 'bank_deposit',
      issuer: 'woori-bank',
      amount: parseWon(amt!),
      direction: out ? 'out' : 'in',
      ...smsTime(input.receivedAt, Number(m), Number(d), Number(hh), Number(mm)),
      counterparty: cp?.trim() || undefined,
      accountTail: acct!.startsWith('*') ? acct!.slice(1) : acct,
    };
  }
  const [head, ...rest] = lines;
  const h = head?.match(HEADER);
  if (!h) return NOTICE.test(input.text) ? noticeSms(input, 'woori-bank') : unknownSms(input, 'woori-bank');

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
