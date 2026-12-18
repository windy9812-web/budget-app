import { ym, ymd } from './time';

export type BudgetMonth = { key: string; start: string; end: string; days: number };

const DAY = 86_400_000;
const parse = (date: string) => date.split('-').map(Number) as [number, number, number];
const utc = (date: string) => { const [y, m, d] = parse(date); return Date.UTC(y, m - 1, d); };

/** 날짜('YYYY-MM-DD')가 속한 예산 월. salaryDay일 ~ 다음달 salaryDay-1일, 키는 시작월. */
export function budgetMonthOf(date: string, salaryDay = 21): BudgetMonth {
  const [y, m, d] = parse(date);
  let sy = y, sm = m;
  if (d < salaryDay) { sm -= 1; if (sm === 0) { sm = 12; sy -= 1; } }
  let ey = sy, em = sm + 1;
  if (em === 13) { em = 1; ey += 1; }
  const start = ymd(sy, sm, salaryDay);
  const endDate = new Date(Date.UTC(ey, em - 1, salaryDay) - DAY);
  const end = ymd(endDate.getUTCFullYear(), endDate.getUTCMonth() + 1, endDate.getUTCDate());
  return { key: ym(sy, sm), start, end, days: (utc(end) - utc(start)) / DAY + 1 };
}

/** 예산 월 안에서 오늘까지 지난 날 수(시작일 포함, 0~days). */
export function elapsedDays(p: BudgetMonth, today: string): number {
  const n = (utc(today) - utc(p.start)) / DAY + 1;
  return Math.max(0, Math.min(p.days, n));
}

/** 'YYYY-MM' 두 달 사이 개월 수(양 끝 포함). */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  return (ty - fy) * 12 + (tm - fm) + 1;
}
