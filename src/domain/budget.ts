import { roundTo10k } from './money';
import type { Status } from './status';
export { worstStatus } from './status';

export type BudgetKind = 'variable' | 'fixed' | 'child';

/**
 * 예산 상태(CLAUDE.md §4). 비율은 정수 곱셈으로만 비교한다.
 * - 위험: 사용 ≥ 상한(고정비·아이생활비는 사용 > 상한) / 주의: 사용 ≥ 80% 또는 (변동비만) 사용률 > 경과율 + 5%p
 */
export function budgetStatus(a: { used: number; cap: number; kind: BudgetKind; elapsed: number; days: number }): Status {
  const { used, cap, kind, elapsed, days } = a;
  if (cap <= 0) return used > 0 ? 'alarm' : 'inactive';
  // 고정비·아이생활비는 예정액을 그대로 내는 게 정상 → 넘을 때만 위험
  if (kind === 'variable' ? used >= cap : used > cap) return 'alarm';
  if (kind !== 'variable' && used === cap) return 'ok';
  if (used * 100 >= cap * 80) return 'warn';
  if (kind === 'variable' && used * days * 100 > cap * (elapsed * 100 + 5 * days)) return 'warn';
  return 'ok';
}

export type MonthlyStats = { months: number; avg: number; min: number; max: number; median: number; suggested: number };

/** 월별 합계 목록(보통 12개월) → 통계와 상한 제안(평균 만원 반올림). */
export function monthlyStats(totals: number[]): MonthlyStats | null {
  if (totals.length === 0) return null;
  const s = [...totals].sort((a, b) => a - b);
  const n = s.length;
  const avg = Math.round(s.reduce((a, b) => a + b, 0) / n);
  const mid = n >> 1;
  const median = n % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
  return { months: n, avg, min: s[0]!, max: s[n - 1]!, median, suggested: roundTo10k(avg) };
}

/** 오늘 포함 남은 날 동안 하루에 쓸 수 있는 금액(원, 내림). */
export function dailyAllowance(a: { cap: number; used: number; days: number; elapsed: number }): number {
  const remainingDays = Math.max(1, a.days - a.elapsed + 1);
  return Math.max(0, Math.floor((a.cap - a.used) / remainingDays));
}
