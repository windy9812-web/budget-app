import { assetsView } from './assets-view';

const a = {
  retireMonth: '2035-12', resumeMonth: '2027-03', savingsTarget: 100_000_000, actualMonthly: 1_650_000,
  minus: { limit: 10_000_000, balance: 2_600_000, goal: 5_000_000, goalDate: '2027-02-28' },
  loans: [
    { id: 'x', balance: 47_500_000, monthlyInterest: 190_000 },
    { id: 'y', balance: 8_000_000, monthlyInterest: 52_000 },
  ],
  openingDebt: 60_000_000,
  properties: [{ marketValue: 300_000_000, deposit: 20_000_000 }],
};

describe('assetsView — 목표 화면 집계', () => {
  const v = assetsView(a, '2026-12-18');
  it('마통 목표까지 남은 금액·남은 날·하루 필요액', () => {
    expect(v.minus).toMatchObject({ toGoal: 2_400_000, daysLeft: 73, dailyNeeded: 32_877, pct: 52, usable: 12_600_000 });
  });
  it('총부채·상환률(기준 부채 대비)', () => {
    expect(v.debt).toEqual({ total: 55_500_000, repaid: 4_500_000, pct: 7 });
  });
  it('우선 상환 = 금리 가장 높은 대출', () => {
    expect(v.priority[0]!.id).toBe('y');
  });
  it('순자산·은퇴 페이스(재개 전이면 정보)', () => {
    expect(v.netWorth).toBe(300_000_000 - 20_000_000 - 55_500_000 + 2_600_000);
    expect(v.pace.status).toBe('info');
    expect(v.pace.months).toBe(106);
  });
  it('은퇴 D-day', () => {
    expect(v.retireDays).toBe(3300);
  });
});

describe('assetsView — 마통 잔액이 음수면', () => {
  it('부채에 더해지고 목표까지 남은 금액이 커진다', () => {
    const v = assetsView({ ...a, minus: { ...a.minus, balance: -3_000_000 } }, '2026-12-18');
    expect(v.debt.total).toBe(55_500_000 + 3_000_000);
    expect(v.minus).toMatchObject({ phase: 'repaying', toGoal: 8_000_000, pct: 0, usable: 7_000_000 });
  });
});

describe('마이너스통장: 마이너스면 대출, 플러스면 저축', () => {
  it('마이너스 → 대출 목록에 마통 한 줄(빌린 금액), 저축 0', () => {
    const v = assetsView({ ...a, minus: { ...a.minus, balance: -3_000_000 } }, '2026-12-18');
    expect(v.debtItems.map((d) => [d.id, d.balance])).toEqual([['y', 8_000_000], ['x', 47_500_000], ['minus', 3_000_000]]);
    expect(v.savings).toBe(0);
    expect(v.debt.total).toBe(v.debtItems.reduce((s, d) => s + d.balance, 0));
  });
  it('플러스 → 대출 목록에 없음, 저축 = 잔액', () => {
    const v = assetsView(a, '2026-12-18');
    expect(v.debtItems.some((d) => d.id === 'minus')).toBe(false);
    expect(v.savings).toBe(2_600_000);
  });
  it('마통 금리를 알면 금리 순서에 맞춰 들어간다', () => {
    const v = assetsView({ ...a, minus: { ...a.minus, balance: -3_000_000, rateBp: 700 } }, '2026-12-18');
    expect(v.debtItems.map((d) => d.id)).toEqual(['y', 'minus', 'x']);
  });
});
