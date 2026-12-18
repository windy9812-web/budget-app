import { monthsBetween } from './period';
import type { Status } from './status';

/**
 * 은퇴 목표 페이스(CLAUDE.md §3.5).
 * 필요 = (총부채 + 저축 목표 − 현재 저축) ÷ max(이번 달, 재개월)~은퇴월 개월 수.
 * 상태: 실제 ≥ 필요 정상 / ≥ 80% 주의 / 미만 위험 / 재개 전 정보.
 */
export function retirementPace(a: {
  totalDebt: number; savingsTarget: number; currentSavings: number;
  thisMonth: string; resumeMonth: string; retireMonth: string; actualMonthly: number;
}) {
  const from = a.thisMonth > a.resumeMonth ? a.thisMonth : a.resumeMonth;
  const months = Math.max(1, monthsBetween(from, a.retireMonth));
  const remaining = a.totalDebt + a.savingsTarget - a.currentSavings;
  const requiredMonthly = remaining > 0 ? Math.ceil(remaining / months) : 0;
  const ratioPct = requiredMonthly === 0 ? 100 : Math.floor((a.actualMonthly * 100) / requiredMonthly);

  let status: Status;
  if (a.thisMonth < a.resumeMonth) status = 'info';
  else if (a.actualMonthly >= requiredMonthly) status = 'ok';
  else if (a.actualMonthly * 10 >= requiredMonthly * 8) status = 'warn';
  else status = 'alarm';

  return { months, remaining: Math.max(0, remaining), requiredMonthly, ratioPct, status };
}
