import { parseWon } from '../money';

/**
 * 은행 '대출 이자(원리금) 납부 안내' 알림톡(카카오톡) 글 읽기. 알림톡은 문자가 아니라 앱이 직접 못 읽으므로
 * 사용자가 복사해 붙여넣는다(이자 입력 시트). 모르는 글이면 null.
 */
export type LoanNotice = { interest: number; principal?: number; total?: number; balance?: number; dueDate?: string; loanName?: string };

const num = (s: string | undefined) => (s ? parseWon(s) : undefined);

export function parseLoanNotice(text: string): LoanNotice | null {
  const t = text.normalize('NFKC').replace(/\r/g, '');
  const flat = t.replace(/\s+/g, ' ');
  const interest = num(flat.match(/납입\s*이자\s*:?\s*([\d,]+)\s*원/)?.[1]) ?? num(flat.match(/이자\s*(?:금액)?\s*:\s*([\d,]+)\s*원/)?.[1]);
  if (interest === undefined) return null;
  const d = flat.match(/납입\s*(?:예정)?\s*일\s*:?\s*(\d{4})[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})/);
  const pad = (x: string) => x.padStart(2, '0');
  return {
    interest,
    principal: num(flat.match(/상환\s*원금\s*:?\s*([\d,]+)\s*원/)?.[1]),
    total: num(flat.match(/납입\s*금액\s*:?\s*([\d,]+)\s*원/)?.[1]),
    balance: num(flat.match(/대출\s*잔액\s*:?\s*([\d,]+)\s*원/)?.[1]),
    dueDate: d ? `${d[1]}-${pad(d[2]!)}-${pad(d[3]!)}` : undefined,
    loanName: t.match(/대출명\s*:\s*([^\n]+(?:\n(?![-–ㆍ·]\s*\S+\s*:)[^\n[]+)?)/)?.[1]?.replace(/\s+/g, ' ').trim(),
  };
}

/** 대출 고르기: 알림톡의 대출 잔액과 같은(없으면 1% 안쪽으로 가장 가까운) 대출. */
export function matchLoanByBalance<T extends { id: string }>(loans: T[], balanceOf: (l: T) => number, balance?: number): T | undefined {
  if (balance === undefined) return undefined;
  const exact = loans.find((l) => balanceOf(l) === balance);
  if (exact) return exact;
  const near = loans.map((l) => ({ l, d: Math.abs(balanceOf(l) - balance) })).sort((a, b) => a.d - b.d)[0];
  return near && near.d * 100 <= balance ? near.l : undefined;
}
