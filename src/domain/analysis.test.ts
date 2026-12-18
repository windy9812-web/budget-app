import { changeReport, monthKeys, monthlySeries, pruneHistory, yearlyTotals } from './analysis';
import type { BudgetTx } from './summary';
import { kstEpoch } from './time';

let n = 0;
const tx = (y: number, m: number, d: number, amount: number, l1: BudgetTx['l1'], l2?: string, extra: Partial<BudgetTx> = {}): BudgetTx => ({
  id: `a${n++}`, occurredAt: kstEpoch(y, m, d, 12), amount, direction: 'out', status: 'confirmed', l1, l2, ...extra,
});

describe('monthKeys — 최근 n개 예산 월(오래된 순)', () => {
  it('해를 넘긴다', () => {
    expect(monthKeys('2027-02', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
});

describe('pruneHistory — 5년(60개 예산 월)만 보관', () => {
  it('현재 예산 월 포함 60개월보다 오래된 거래는 지운다', () => {
    const keep = tx(2022, 1, 21, 1, '변동비', '마트'); // 2022-01분 = 60번째 달(2026-12분부터 거꾸로)
    const drop = tx(2022, 1, 20, 1, '변동비', '마트'); // 2021-12분 = 61번째 달
    expect(pruneHistory([keep, drop], '2026-12-25').map((t) => t.id)).toEqual([keep.id]);
  });
});

describe('monthlySeries · changeReport · yearlyTotals', () => {
  const txs = [
    tx(2026, 10, 25, 100_000, '변동비', '마트'), tx(2026, 11, 25, 200_000, '변동비', '마트'),
    tx(2026, 12, 25, 330_000, '변동비', '마트'),
    tx(2026, 10, 26, 50_000, '변동비', '배달'), tx(2026, 11, 26, 50_000, '변동비', '배달'), tx(2026, 12, 26, 20_000, '변동비', '배달'),
    tx(2026, 12, 27, 300_000, '고정비', '관리비'),
    tx(2026, 12, 28, 230_000, '세금', '자동차세'),
    tx(2026, 12, 29, 9_000, '변동비', '마트', { direction: 'in', cancel: true }),
    tx(2026, 12, 30, 99_999, '변동비', '마트', { status: 'needs_review' }),
    tx(2026, 12, 21, 7_000_000, undefined, undefined, { direction: 'in', inCategory: '월급-나' }),
    tx(2027, 1, 10, 3_000_000, undefined, undefined, { direction: 'in', inCategory: '성과급' }),
  ];
  const keys = monthKeys('2026-12', 3);
  const s = monthlySeries(txs, keys);
  it('월별 L1 합계·L2별·수입', () => {
    expect(s.map((m) => m.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(s[2]).toMatchObject({ 변동비: 341_000, 고정비: 300_000, 세금: 230_000, income: 10_000_000 });
    expect(s[2]!.byL2).toMatchObject({ 마트: 321_000, 배달: 20_000, 관리비: 300_000, 자동차세: 230_000 });
  });
  it('변화: 이번 달 vs 지난달·이전 평균, 차이 큰 순', () => {
    const r = changeReport(s, ['마트', '배달']);
    expect(r).toEqual([
      { l2: '마트', current: 321_000, prev: 200_000, avg: 150_000, diffPrev: 121_000, diffAvg: 171_000, pctVsAvg: 114 },
      { l2: '배달', current: 20_000, prev: 50_000, avg: 50_000, diffPrev: -30_000, diffAvg: -30_000, pctVsAvg: -60 },
    ]);
  });
  it('연도별 합계(예산 월 시작월의 해 기준)', () => {
    expect(yearlyTotals(s)).toEqual([
      { year: 2026, months: 3, 변동비: 741_000, 고정비: 300_000, 아이생활비: 0, 세금: 230_000, income: 10_000_000 },
    ]);
  });
});

import { capStats } from './analysis';
describe('capStats — 항목별 12개월 통계와 상한 제안', () => {
  it('끝난 달들의 L2 합계로 평균·최소·최대, 제안 = 평균 만원 반올림', () => {
    const series = monthlySeries([
      tx(2026, 9, 25, 120_000, '변동비', '배달'), tx(2026, 10, 25, 180_000, '변동비', '배달'), tx(2026, 11, 25, 150_000, '변동비', '배달'),
    ], monthKeys('2026-11', 3));
    expect(capStats(series, ['배달', '문화'])).toEqual({
      배달: { months: 3, avg: 150_000, min: 120_000, max: 180_000, median: 150_000, suggested: 150_000 },
      문화: null,
    });
  });
});
