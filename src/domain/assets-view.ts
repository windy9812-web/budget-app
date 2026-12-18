import { retirementPace } from './goals';
import { minusAccountView, netWorth, repaymentPriority, type LoanRateInput } from './loans';

const DAY = 86_400_000;
const utc = (d: string) => { const [y, m, dd] = d.split('-').map(Number) as [number, number, number]; return Date.UTC(y, m - 1, dd); };
const lastDayOf = (ym: string) => { const [y, m] = ym.split('-').map(Number) as [number, number]; return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

export type AssetsInput = {
  retireMonth: string; resumeMonth: string; savingsTarget: number; actualMonthly: number;
  minus: { limit: number; balance: number; goal: number; goalDate: string };
  loans: LoanRateInput[];
  openingDebt: number;
  properties: { marketValue: number; deposit: number }[];
};

/** 목표·계획 화면 집계. today는 'YYYY-MM-DD'(KST). */
export function assetsView(a: AssetsInput, today: string) {
  const m = minusAccountView(a.minus);
  const daysLeft = Math.max(0, (utc(a.minus.goalDate) - utc(today)) / DAY + 1);
  const loanSum = a.loans.reduce((s, l) => s + l.balance, 0);
  const total = loanSum + m.debt;
  const repaid = Math.max(0, a.openingDebt - total);
  return {
    minus: {
      ...m, daysLeft,
      dailyNeeded: daysLeft > 0 ? Math.ceil(m.toGoal / daysLeft) : m.toGoal,
      pct: a.minus.goal > 0 ? Math.floor((Math.max(0, a.minus.balance) * 100) / a.minus.goal) : 0,
    },
    debt: { total, repaid, pct: a.openingDebt > 0 ? Math.floor((repaid * 100) / a.openingDebt) : 0 },
    priority: repaymentPriority(a.loans),
    netWorth: netWorth({ properties: a.properties, loanBalances: a.loans.map((l) => l.balance), minusBalance: a.minus.balance }),
    pace: retirementPace({
      totalDebt: total, savingsTarget: a.savingsTarget, currentSavings: m.savings,
      thisMonth: today.slice(0, 7), resumeMonth: a.resumeMonth, retireMonth: a.retireMonth, actualMonthly: a.actualMonthly,
    }),
    retireDays: (utc(lastDayOf(a.retireMonth)) - utc(today)) / DAY,
  };
}
export type AssetsView = ReturnType<typeof assetsView>;
