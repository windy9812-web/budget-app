import { retirementPace } from './goals';
import { minusAccountView, netWorth, repaymentPriority, type LoanRateInput } from './loans';

const DAY = 86_400_000;
const utc = (d: string) => { const [y, m, dd] = d.split('-').map(Number) as [number, number, number]; return Date.UTC(y, m - 1, dd); };
const lastDayOf = (ym: string) => { const [y, m] = ym.split('-').map(Number) as [number, number]; return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

export type AssetsInput = {
  retireMonth: string; resumeMonth: string; savingsTarget: number; actualMonthly: number;
  minus: { limit: number; balance: number; goal: number; goalDate: string; rateBp?: number };
  loans: LoanRateInput[];
  openingDebt: number;
  properties: { marketValue: number; deposit: number }[];
};

/** 대출 목록 한 줄. kind 'minus' = 마이너스통장 음수 잔액(rateBp -1 = 금리 미입력). */
export type DebtItem = { id: string; kind: 'loan' | 'minus'; balance: number; rateBp: number; estimated: boolean };

/** 목표·계획 화면 집계. today는 'YYYY-MM-DD'(KST). */
export function assetsView(a: AssetsInput, today: string) {
  const m = minusAccountView(a.minus);
  const daysLeft = Math.max(0, (utc(a.minus.goalDate) - utc(today)) / DAY + 1);
  const loanSum = a.loans.reduce((s, l) => s + l.balance, 0);
  const total = loanSum + m.debt;
  // 마통이 마이너스면 대출 목록에 한 줄로 들어간다(금리 모르면 맨 뒤), 플러스면 저축.
  const priority = repaymentPriority(a.loans);
  const debtItems: DebtItem[] = priority.map((l) => ({ ...l, kind: 'loan' as const }));
  if (m.debt > 0) {
    const item: DebtItem = { id: 'minus', kind: 'minus', balance: m.debt, rateBp: a.minus.rateBp ?? -1, estimated: false };
    const at = a.minus.rateBp === undefined ? -1 : debtItems.findIndex((d) => d.rateBp < item.rateBp);
    if (at < 0) debtItems.push(item); else debtItems.splice(at, 0, item);
  }
  const repaid = Math.max(0, a.openingDebt - total);
  return {
    minus: {
      ...m, daysLeft,
      dailyNeeded: daysLeft > 0 ? Math.ceil(m.toGoal / daysLeft) : m.toGoal,
      pct: a.minus.goal > 0 ? Math.floor((Math.max(0, a.minus.balance) * 100) / a.minus.goal) : 0,
    },
    debtItems,
    savings: Math.max(0, a.minus.balance),
    debt: { total, repaid, pct: a.openingDebt > 0 ? Math.floor((repaid * 100) / a.openingDebt) : 0 },
    priority,
    netWorth: netWorth({ properties: a.properties, loanBalances: a.loans.map((l) => l.balance), minusBalance: a.minus.balance }),
    pace: retirementPace({
      totalDebt: total, savingsTarget: a.savingsTarget, currentSavings: m.savings,
      thisMonth: today.slice(0, 7), resumeMonth: a.resumeMonth, retireMonth: a.retireMonth, actualMonthly: a.actualMonthly,
    }),
    retireDays: (utc(lastDayOf(a.retireMonth)) - utc(today)) / DAY,
  };
}
export type AssetsView = ReturnType<typeof assetsView>;
