import { budgetStatus, dailyAllowance, type BudgetKind } from './budget';
import { elapsedDays, type BudgetMonth } from './period';
import { type Status } from './status';
import { kstDate } from './time';
import type { L1, TxStatus } from './sms/types';

/** 예산 집계에 필요한 거래 필드. */
export type BudgetTx = {
  id: string; occurredAt: number; amount: number; direction: 'in' | 'out'; status: TxStatus;
  l1?: L1; l2?: string; l3?: string; cancel?: boolean;
  /** 입금 분류(수동 입력): 월급-나 / 월급-남편 / 성과급 / 기타 */
  inCategory?: string;
};
export type BudgetCap = { l1: L1; l2: string; cap: number };

export type BudgetRow = {
  l1: L1; l2: string; used: number; cap: number; count: number; pct: number; status: Status; topL3?: string;
  /** false = 현황만 보는 항목(고정비·세금): 상태 판정·알람에서 뺀다. */
  monitored: boolean;
};

/** 지출 합계에 더할 부호: 지출 +1, 취소 −1, 그 밖의 입금 0. 합계·목록이 모두 이것을 쓴다. */
export const spendSign = (t: Pick<BudgetTx, 'direction' | 'cancel'>): 1 | -1 | 0 => (t.cancel ? -1 : t.direction === 'out' ? 1 : 0);
/** 화면·합계용 금액: 취소면 음수. */
export const signedAmount = (t: Pick<BudgetTx, 'amount' | 'cancel'>): number => (t.cancel ? -t.amount : t.amount);

const KIND: Record<L1, BudgetKind> = { 변동비: 'variable', 고정비: 'fixed', 아이생활비: 'child', 세금: 'fixed' };
const MONITORED: Record<L1, boolean> = { 변동비: true, 아이생활비: true, 고정비: false, 세금: false };
const RANK: Record<Status, number> = { alarm: 4, warn: 3, info: 2, ok: 1, inactive: 0 };
const byRisk = (a: BudgetRow, b: BudgetRow) => RANK[b.status] - RANK[a.status] || b.pct - a.pct;
const pctOf = (used: number, cap: number) => (cap > 0 ? Math.floor((used * 100) / cap) : used > 0 ? 100 : 0);

/** 한 예산 월의 화면용 집계(홈·예산 화면 공용). 분류 대기·무시 거래는 집계하지 않는다. */
export function summarizeBudget(a: { txs: BudgetTx[]; caps: BudgetCap[]; period: BudgetMonth; today: string }) {
  const { period, today } = a;
  const elapsed = elapsedDays(period, today);
  const inPeriod = (t: BudgetTx) => { const d = kstDate(t.occurredAt); return d >= period.start && d <= period.end; };

  const used = new Map<string, { sum: number; count: number; l3: Map<string, number> }>();
  let reviewCount = 0;
  for (const t of a.txs) {
    if (!inPeriod(t)) continue;
    if (t.status === 'needs_review') { reviewCount++; continue; }
    if (t.status !== 'confirmed' || !t.l1 || !t.l2) continue;
    const sign = spendSign(t);
    if (!sign) continue;
    const key = `${t.l1}/${t.l2}`;
    const u = used.get(key) ?? { sum: 0, count: 0, l3: new Map() };
    u.sum += sign * t.amount;
    if (sign > 0) {
      u.count++;
      if (t.l3) u.l3.set(t.l3, (u.l3.get(t.l3) ?? 0) + 1);
    }
    used.set(key, u);
  }

  // 세금은 종류가 늘 수 있다: 상한 목록에 없는 종류도 줄로 보여준다(상한 0)
  const caps = [...a.caps];
  for (const key of used.keys()) {
    const [l1, l2] = key.split('/') as [L1, string];
    if (l1 === '세금' && !caps.some((c) => c.l1 === l1 && c.l2 === l2)) caps.push({ l1, l2, cap: 0 });
  }
  const rows: BudgetRow[] = caps.map((c) => {
    const u = used.get(`${c.l1}/${c.l2}`);
    const sum = u?.sum ?? 0;
    const topL3 = u && [...u.l3].sort((x, y) => y[1] - x[1])[0]?.[0];
    return {
      l1: c.l1, l2: c.l2, used: sum, cap: c.cap, count: u?.count ?? 0, pct: pctOf(sum, c.cap),
      status: MONITORED[c.l1] ? budgetStatus({ used: sum, cap: c.cap, kind: KIND[c.l1], elapsed, days: period.days }) : 'ok',
      topL3, monitored: MONITORED[c.l1],
    };
  });
  const order: L1[] = ['변동비', '고정비', '아이생활비', '세금'];
  rows.sort((x, y) => order.indexOf(x.l1) - order.indexOf(y.l1) || byRisk(x, y));

  const vRows = rows.filter((r) => r.l1 === '변동비');
  const vUsed = vRows.reduce((s, r) => s + r.used, 0);
  const vCap = vRows.reduce((s, r) => s + r.cap, 0);
  const alarms = rows.filter((r) => r.monitored && (r.status === 'alarm' || r.status === 'warn')).sort(byRisk);
  const totals = Object.fromEntries(order.map((l1) => [l1, rows.filter((r) => r.l1 === l1).reduce((a, r) => a + r.used, 0)])) as Record<L1, number>;

  return {
    period, elapsed, days: period.days, tickPct: Math.floor((elapsed * 100) / period.days),
    rows, alarms, reviewCount, totals,
    counts: { alarm: alarms.filter((r) => r.status === 'alarm').length, warn: alarms.filter((r) => r.status === 'warn').length },
    variable: {
      used: vUsed, cap: vCap, remaining: Math.max(0, vCap - vUsed), pct: pctOf(vUsed, vCap),
      daily: dailyAllowance({ cap: vCap, used: vUsed, days: period.days, elapsed }),
      remainingDays: period.days - elapsed + 1,
      status: budgetStatus({ used: vUsed, cap: vCap, kind: 'variable', elapsed, days: period.days }),
    },
  };
}
export type BudgetSummary = ReturnType<typeof summarizeBudget>;
