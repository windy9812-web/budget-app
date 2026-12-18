import type { BudgetMonth } from '../domain/period';
import { kstDate } from '../domain/time';
import type { AppTx } from '../data/demo';

const inPeriod = (t: AppTx, p: BudgetMonth) => { const d = kstDate(t.occurredAt); return d >= p.start && d <= p.end; };
const prevPeriod = (p: BudgetMonth): BudgetMonth => {
  const [y, m] = p.key.split('-').map(Number) as [number, number];
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  return { key: `${py}-${pad(pm)}`, start: `${py}-${pad(pm)}-${p.start.slice(8)}`, end: `${p.start.slice(0, 8)}${pad(Number(p.start.slice(8)) - 1)}`, days: 0 };
};
const sum = (list: AppTx[]) => list.reduce((s, t) => s + t.amount, 0);

/** 홈 '할 일': 이번 예산 월에 직접 입력해야 하는 것(급여·상여금·이자·세금)의 입력 현황. */
export function monthTodo(txs: AppTx[], period: BudgetMonth, manualLoanIds: string[]) {
  const cur = txs.filter((t) => t.status === 'confirmed' && inPeriod(t, period));
  const prev = txs.filter((t) => t.status === 'confirmed' && inPeriod(t, prevPeriod(period)));
  const salary = (cat: string) => {
    const now = cur.filter((t) => t.inCategory === cat);
    const before = prev.filter((t) => t.inCategory === cat);
    return { done: now.length > 0, amount: sum(now), last: now.length ? sum(now) : sum(before) };
  };
  const paid = new Set(cur.filter((t) => t.l2 === '대출이자' && t.loanId).map((t) => t.loanId!));
  const interest = { done: manualLoanIds.filter((id) => paid.has(id)), pending: manualLoanIds.filter((id) => !paid.has(id)) };
  const bonus = cur.filter((t) => t.inCategory === '성과급');
  const tax = cur.filter((t) => t.l1 === '세금');
  const s = { me: salary('월급-나'), spouse: salary('월급-남편') };
  return {
    salary: s,
    interest,
    bonus: { count: bonus.length, total: sum(bonus) },
    tax: { count: tax.length, total: sum(tax) },
    pendingCount: (s.me.done ? 0 : 1) + (s.spouse.done ? 0 : 1) + interest.pending.length,
  };
}
