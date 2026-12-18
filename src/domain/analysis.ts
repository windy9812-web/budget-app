import { monthlyStats, type MonthlyStats } from './budget';
import { budgetMonthOf } from './period';
import type { L1 } from './sms/types';
import type { BudgetTx } from './summary';
import { kstDate } from './time';

/** 기기에 보관하는 기간: 현재 예산 월 포함 60개(5년). */
export const RETENTION_MONTHS = 60;

const shift = (key: string, n: number) => {
  const [y, m] = key.split('-').map(Number) as [number, number];
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};

/** currentKey로 끝나는 최근 n개 예산 월 키(오래된 순). */
export function monthKeys(currentKey: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => shift(currentKey, i - n + 1));
}

/** 5년보다 오래된 거래를 지운다(기기 저장 공간·개인정보 최소화). */
export function pruneHistory<T extends { occurredAt: number }>(txs: T[], today: string, salaryDay = 21, months = RETENTION_MONTHS): T[] {
  const oldest = shift(budgetMonthOf(today, salaryDay).key, -(months - 1));
  return txs.filter((t) => budgetMonthOf(kstDate(t.occurredAt), salaryDay).key >= oldest);
}

export type MonthTotals = Record<L1, number> & { key: string; income: number; byL2: Record<string, number> };

/** 예산 월별 합계. 확정 거래만, 취소는 차감, 입금은 inCategory가 있는 것만 수입. */
export function monthlySeries(txs: BudgetTx[], keys: string[], salaryDay = 21): MonthTotals[] {
  const map = new Map<string, MonthTotals>(keys.map((k) => [k, { key: k, 변동비: 0, 고정비: 0, 아이생활비: 0, 세금: 0, income: 0, byL2: {} }]));
  for (const t of txs) {
    if (t.status !== 'confirmed') continue;
    const m = map.get(budgetMonthOf(kstDate(t.occurredAt), salaryDay).key);
    if (!m) continue;
    if (t.direction === 'in' && t.inCategory) { m.income += t.amount; continue; }
    if (!t.l1 || !t.l2) continue;
    const sign = t.direction === 'out' ? 1 : t.cancel ? -1 : 0;
    m[t.l1] += sign * t.amount;
    m.byL2[t.l2] = (m.byL2[t.l2] ?? 0) + sign * t.amount;
  }
  return keys.map((k) => map.get(k)!);
}

export type Change = { l2: string; current: number; prev: number; avg: number; diffPrev: number; diffAvg: number; pctVsAvg: number };

/** 마지막 달을 직전 달·이전 최대 12개월 평균과 비교. 평균과 차이가 큰 순. */
/** 기록이 처음 생긴 달부터(앞쪽 0인 달 제외) — 문자 기록이 없던 달이 평균을 낮추지 않게. */
export function sinceFirstData(vals: number[]): number[] {
  const i = vals.findIndex((v) => v !== 0);
  return i < 0 ? [] : vals.slice(i);
}

export function changeReport(series: MonthTotals[], l2s: string[]): Change[] {
  const cur = series[series.length - 1];
  if (!cur) return [];
  const before = series.slice(0, -1).slice(-12);
  const prevM = before[before.length - 1];
  return l2s
    .map((l2) => {
      const current = cur.byL2[l2] ?? 0;
      const prev = prevM?.byL2[l2] ?? 0;
      const vals = sinceFirstData(before.map((m) => m.byL2[l2] ?? 0));
      const avg = vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : 0;
      const diffAvg = current - avg;
      return { l2, current, prev, avg, diffPrev: current - prev, diffAvg, pctVsAvg: avg ? Math.trunc((diffAvg * 100) / avg) : 0 };
    })
    .sort((a, b) => Math.abs(b.diffAvg) - Math.abs(a.diffAvg));
}

export type YearTotals = Record<L1, number> & { year: number; months: number; income: number };

/** 연도별 합계(예산 월 시작월의 해 기준). */
export function yearlyTotals(series: MonthTotals[]): YearTotals[] {
  const out = new Map<number, YearTotals>();
  for (const m of series) {
    const year = Number(m.key.slice(0, 4));
    const y = out.get(year) ?? { year, months: 0, 변동비: 0, 고정비: 0, 아이생활비: 0, 세금: 0, income: 0 };
    y.months++; y.변동비 += m.변동비; y.고정비 += m.고정비; y.아이생활비 += m.아이생활비; y.세금 += m.세금; y.income += m.income;
    out.set(year, y);
  }
  return [...out.values()];
}

/**
 * 연도별 합계에서 앞쪽의 '기록이 거의 없는 해'를 뺀다: 변동비 기록이 있는 달이 3개월 미만인 해는
 * 비교에 쓰기 어려워서(사용자 결정). 그런 해가 전부면 기록 있는 해를 모두 보여준다.
 */
export function yearlyTotalsTrimmed(series: MonthTotals[], minMonths = 3): YearTotals[] {
  const years = yearlyTotals(series);
  const spendMonths = (y: number) => series.filter((m) => Number(m.key.slice(0, 4)) === y && m.변동비 > 0).length;
  const first = years.findIndex((y) => spendMonths(y.year) >= minMonths);
  if (first >= 0) return years.slice(first);
  return years.filter((y) => y.변동비 || y.고정비 || y.아이생활비 || y.세금 || y.income);
}

/** 상한 설정용: 항목별 월 합계(끝난 달들)의 평균·최소·최대·중앙값·제안값. 기록이 전혀 없으면 null. */
export function capStats(series: MonthTotals[], l2s: string[]): Record<string, MonthlyStats | null> {
  return Object.fromEntries(l2s.map((l2) => {
    const vals = sinceFirstData(series.map((m) => m.byL2[l2] ?? 0));
    return [l2, vals.length ? monthlyStats(vals) : null];
  }));
}
