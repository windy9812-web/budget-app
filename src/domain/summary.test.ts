import { summarizeBudget, type BudgetTx } from './summary';
import { budgetMonthOf } from './period';
import { kstEpoch } from './time';

const period = budgetMonthOf('2026-12-21'); // 12/21 ~ 1/20, 31일
let n = 0;
const tx = (d: [number, number, number], amount: number, l1: BudgetTx['l1'], l2: string, extra: Partial<BudgetTx> = {}): BudgetTx => ({
  id: `t${n++}`, occurredAt: kstEpoch(d[0], d[1], d[2], 12), amount, direction: 'out', status: 'confirmed', l1, l2, ...extra,
});
const caps = [
  { l1: '변동비' as const, l2: '배달', cap: 100_000 },
  { l1: '변동비' as const, l2: '마트', cap: 300_000 },
  { l1: '변동비' as const, l2: '카페&외식', cap: 100_000 },
  { l1: '고정비' as const, l2: '공과금', cap: 500_000 },
  { l1: '세금' as const, l2: '자동차세', cap: 0 },
];

describe('summarizeBudget', () => {
  const txs = [
    tx([2026, 12, 21], 60_000, '변동비', '배달', { l3: '우아한형제들' }),
    tx([2026, 12, 30], 50_000, '변동비', '배달', { l3: '우아한형제들' }),
    tx([2026, 12, 25], 85_000, '변동비', '카페&외식'),
    tx([2026, 12, 26], 60_000, '변동비', '마트'),
    tx([2026, 12, 22], 450_000, '고정비', '공과금'),
    tx([2027, 1, 2], 230_000, '세금', '자동차세'),
    tx([2026, 12, 20], 999_999, '변동비', '마트'),                          // 이전 예산 월
    tx([2026, 12, 27], 77_000, '변동비', '기타', { status: 'needs_review' }), // 분류 대기 → 미집계
    tx([2026, 12, 28], 5_000, '변동비', '마트', { status: 'ignored' }),
    tx([2026, 12, 29], 10_000, '변동비', '마트', { direction: 'in', cancel: true }), // 취소 → 차감
  ];
  const s = summarizeBudget({ txs, caps, period, today: '2027-01-05' });

  it('기간·상태로 거르고 취소는 차감', () => {
    const row = (l2: string) => s.rows.find((r) => r.l2 === l2)!;
    expect(row('배달')).toMatchObject({ used: 110_000, cap: 100_000, count: 2, status: 'alarm', pct: 110, topL3: '우아한형제들' });
    expect(row('마트')).toMatchObject({ used: 50_000, status: 'ok' });
    expect(row('카페&외식')).toMatchObject({ used: 85_000, status: 'warn' });
    expect(row('공과금')).toMatchObject({ used: 450_000, monitored: false });
    expect(row('배달').monitored).toBe(true);
  });
  it('경과일·오늘 기준선(%)', () => {
    expect([s.elapsed, s.days, s.tickPct]).toEqual([16, 31, 51]);
  });
  it('변동비 합계와 하루 사용 가능액', () => {
    expect(s.variable).toMatchObject({ used: 245_000, cap: 500_000, remaining: 255_000, daily: 15_937, status: 'ok' });
  });
  it('알람은 위험 먼저, 같은 상태면 사용률 높은 순', () => {
    expect(s.alarms.map((r) => r.l2)).toEqual(['배달', '카페&외식']);
    expect(s.counts).toEqual({ alarm: 1, warn: 1 });
    expect(s.reviewCount).toBe(1);
  });
  it('고정비·세금은 현황만(상태 판정·알람 없음), 세금 합계', () => {
    expect(s.rows.find((r) => r.l2 === '자동차세')).toMatchObject({ used: 230_000, monitored: false });
    expect(s.totals).toMatchObject({ 고정비: 450_000, 세금: 230_000, 변동비: 245_000 });
  });
  it('같은 L1 안에서 나쁜 상태 → 사용률 순 정렬', () => {
    expect(s.rows.filter((r) => r.l1 === '변동비').map((r) => r.l2)).toEqual(['배달', '카페&외식', '마트']);
  });
});
