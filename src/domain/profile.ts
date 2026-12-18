/**
 * 내 정보(첫 실행 설정에서 입력). 실제 값은 기기 저장소에만 있다 — 코드·테스트엔 가짜 값만.
 */
import type { AssetsInput } from './assets-view';

export type LoanProfile = {
  id: string;
  name: string;
  owner: '본인' | '배우자';
  /** 기준 잔액(설정 시점). 이후 잔액 = 기준 잔액 − Σ상환. */
  balance: number;
  monthlyInterest: number;
  /** sms: 공과금통장 출금 문자로 자동, manual: 홈 할 일에서 직접 입력 */
  interestSource: 'sms' | 'manual';
  /** 금리(bp, 4.5% = 450). 없으면 월 이자로 추정. */
  rateBp?: number;
};

export type Profile = {
  mode: 'demo' | 'real';
  retireMonth: string;
  resumeMonth: string;
  savingsTarget: number;
  actualMonthly: number;
  allocation: { utility: number; living: number; child: number };
  childSupport?: { amount: number; startMonth: string };
  minus: { limit: number; goal: number; goalDate: string; rateBp?: number };
  loans: LoanProfile[];
  properties: { name: string; marketValue: number; deposit: number }[];
  /** 추적 시작 때 총부채(Σ대출 + 마통 음수) — 상환률 기준. */
  openingDebt: number;
};

/** '1,000,000' → 1000000. 비었거나 정수가 아니면 null. */
export function parseWonInput(v: string): number | null {
  const s = v.replace(/[,\s]/g, '');
  if (!/^-?\d+$/.test(s)) return null;
  return Number(s);
}

/** '4.5'(%) → 450(bp). 비었으면 undefined, 숫자가 아니면 null. */
export function parsePercentBp(v: string): number | undefined | null {
  const s = v.trim().replace('%', '');
  if (s === '') return undefined;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [i, f = ''] = s.split('.') as [string, string?];
  return Number(i) * 100 + Number((f + '00').slice(0, 2));
}

export function openingDebtOf(loans: Pick<LoanProfile, 'balance'>[], minusBalance: number): number {
  return loans.reduce((s, l) => s + l.balance, 0) + Math.max(0, -minusBalance);
}

const YM = /^(\d{4})-(0[1-9]|1[0-2])$/;
const validDate = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return false;
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, da));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === da;
};
const nonNeg = (n: number) => Number.isInteger(n) && n >= 0;

/** 검사 결과: 필드 경로 → 메시지. 빈 객체면 통과. today는 'YYYY-MM-DD'. */
export function validateProfile(p: Profile, today: string): Record<string, string> {
  const e: Record<string, string> = {};
  const thisMonth = today.slice(0, 7);
  if (!YM.test(p.retireMonth)) e.retireMonth = '연-월을 골라 주세요';
  else if (p.retireMonth <= thisMonth) e.retireMonth = '이번 달 이후로 골라 주세요';
  if (!YM.test(p.resumeMonth)) e.resumeMonth = '연-월을 골라 주세요';
  else if (YM.test(p.retireMonth) && p.resumeMonth > p.retireMonth) e.resumeMonth = '은퇴월보다 늦을 수 없어요';
  if (!nonNeg(p.savingsTarget)) e.savingsTarget = '0원 이상 금액';
  if (!nonNeg(p.actualMonthly)) e.actualMonthly = '0원 이상 금액';
  for (const k of ['utility', 'living', 'child'] as const) if (!nonNeg(p.allocation[k])) e[`allocation.${k}`] = '0원 이상 금액';
  if (p.childSupport) {
    if (!nonNeg(p.childSupport.amount)) e['childSupport.amount'] = '0원 이상 금액';
    if (!YM.test(p.childSupport.startMonth)) e['childSupport.startMonth'] = '연-월을 골라 주세요';
  }
  if (!nonNeg(p.minus.limit)) e['minus.limit'] = '0원 이상 금액';
  if (!nonNeg(p.minus.goal)) e['minus.goal'] = '0원 이상 금액';
  if (!validDate(p.minus.goalDate)) e['minus.goalDate'] = '날짜를 골라 주세요';
  if (p.minus.rateBp !== undefined && !(p.minus.rateBp >= 0 && p.minus.rateBp <= 3_000)) e['minus.rateBp'] = '0~30% 사이';
  p.loans.forEach((l, i) => {
    if (!l.name.trim()) e[`loans.${i}.name`] = '이름을 넣어 주세요';
    if (!Number.isInteger(l.balance) || l.balance <= 0) e[`loans.${i}.balance`] = '1원 이상 금액';
    if (!nonNeg(l.monthlyInterest)) e[`loans.${i}.monthlyInterest`] = '0원 이상 금액';
    if (l.rateBp !== undefined && !(l.rateBp >= 0 && l.rateBp <= 3_000)) e[`loans.${i}.rateBp`] = '0~30% 사이';
  });
  p.properties.forEach((x, i) => {
    if (!x.name.trim()) e[`properties.${i}.name`] = '이름을 넣어 주세요';
    if (!nonNeg(x.marketValue)) e[`properties.${i}.marketValue`] = '0원 이상 금액';
    if (!nonNeg(x.deposit)) e[`properties.${i}.deposit`] = '0원 이상 금액';
  });
  return e;
}

export type RepaymentLike = { loanId: string; amount: number; date?: string };

/** 상환을 반영한 대출 잔액. */
export function loanBalanceOf(p: Profile, loanId: string, repayments: RepaymentLike[]): number {
  const l = p.loans.find((x) => x.id === loanId);
  if (!l) return 0;
  return l.balance - repayments.filter((r) => r.loanId === loanId).reduce((s, r) => s + r.amount, 0);
}

/** 목표·계획 화면 계산(assetsView) 입력. */
export function assetsInputOf(p: Profile, minusBalance: number, repayments: RepaymentLike[]): AssetsInput {
  return {
    retireMonth: p.retireMonth, resumeMonth: p.resumeMonth, savingsTarget: p.savingsTarget, actualMonthly: p.actualMonthly,
    minus: { ...p.minus, balance: minusBalance },
    loans: p.loans.map((l) => ({ id: l.id, balance: loanBalanceOf(p, l.id, repayments), monthlyInterest: l.monthlyInterest, rateBp: l.rateBp })),
    openingDebt: p.openingDebt,
    properties: p.properties,
  };
}
