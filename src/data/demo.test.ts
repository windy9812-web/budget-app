import { buildDemoTxs, demoCaps } from './demo';
import { summarizeBudget } from '../domain/summary';
import { budgetMonthOf } from '../domain/period';

describe('데모 데이터', () => {
  const today = '2026-12-18';
  const txs = buildDemoTxs(today);
  const s = summarizeBudget({ txs, caps: demoCaps, period: budgetMonthOf(today), today });
  it('파서를 거쳐 상태가 골고루 나온다', () => {
    expect(s.counts.alarm).toBeGreaterThanOrEqual(1);
    expect(s.counts.warn).toBeGreaterThanOrEqual(1);
    expect(s.reviewCount).toBe(5);
  });
  it('관리비·통신비·대출이자·용돈이 자동 분류된다', () => {
    const l = (k: string) => txs.find((t) => t.l2 === k || t.l3 === k);
    expect(l('아파트관리비')?.l1).toBe('고정비');
    expect(l('통신비')?.l1).toBe('고정비');
    expect(l('대출이자')?.loanId).toBe('me-insurance');
    expect(l('용돈')?.l1).toBe('아이생활비');
  });
  it('취소는 차감되어 집계된다', () => {
    expect(txs.some((t) => t.kind === 'card_cancel' && t.cancel)).toBe(true);
  });
});
