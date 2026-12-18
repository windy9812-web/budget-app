import { monthTodo } from './todo';
import { kstEpoch } from '../domain/time';
import type { AppTx } from '../data/demo';
import { budgetMonthOf } from '../domain/period';

const period = budgetMonthOf('2026-12-18'); // 11/21 ~ 12/20
let n = 0;
const manual = (d: [number, number, number], amount: number, extra: Partial<AppTx>): AppTx => ({
  id: `m${n++}`, kind: 'manual', source: 'manual', amount, direction: 'out', status: 'confirmed',
  occurredAt: kstEpoch(d[0], d[1], d[2], 9), timeSource: 'received', ...extra,
});

describe('monthTodo — 이번 예산 월 입력 현황(급여·상여금·이자·세금)', () => {
  const txs = [
    manual([2026, 11, 21], 7_000_000, { direction: 'in', inCategory: '월급-나' }),
    manual([2026, 10, 21], 6_000_000, { direction: 'in', inCategory: '월급-남편' }), // 지난달
    manual([2026, 12, 1], 190_000, { l1: '고정비', l2: '대출이자', loanId: 'me-bank' }),
    manual([2026, 12, 2], 230_000, { l1: '세금', l2: '자동차세' }),
  ];
  const t = monthTodo(txs, period, ['me-bank', 'spouse-bank']);
  it('급여는 나/배우자 각각, 지난달 금액을 미리 채움값으로', () => {
    expect(t.salary).toEqual({
      me: { done: true, amount: 7_000_000, last: 7_000_000 },
      spouse: { done: false, amount: 0, last: 6_000_000 },
    });
  });
  it('이자: 직접 입력 대출 중 이번 달 남은 것', () => {
    expect(t.interest).toEqual({ done: ['me-bank'], pending: ['spouse-bank'] });
  });
  it('상여금·세금은 건수·합계', () => {
    expect(t.bonus).toEqual({ count: 0, total: 0 });
    expect(t.tax).toEqual({ count: 1, total: 230_000 });
  });
  it('남은 할 일 수 = 급여 미입력 + 이자 미입력', () => {
    expect(t.pendingCount).toBe(2);
  });
});
