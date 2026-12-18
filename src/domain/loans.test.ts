import { estimatedRateBp, loanBalance, minusAccountView, netWorth, repaymentPriority } from './loans';
import { retirementPace } from './goals';

describe('대출', () => {
  it('잔액 = 기준 잔액 − 상환 합계', () => {
    expect(loanBalance(50_000_000, [1_000_000, 2_500_000])).toBe(46_500_000);
  });
  it('금리 추정 = 월이자×12÷잔액 (bp, 반올림)', () => {
    expect(estimatedRateBp(100_000, 24_000_000)).toBe(500);
    expect(estimatedRateBp(175_170, 33_000_000)).toBe(637);
  });
  it('상환 우선순위: 금리 높은 순, 입력 금리 우선, 잔액 0 제외', () => {
    const r = repaymentPriority([
      { id: 'a', balance: 40_000_000, monthlyInterest: 150_000 },
      { id: 'b', balance: 10_000_000, monthlyInterest: 60_000 },
      { id: 'c', balance: 20_000_000, monthlyInterest: 0, rateBp: 650 },
      { id: 'd', balance: 0, monthlyInterest: 0 },
    ]);
    expect(r.map((x) => [x.id, x.rateBp, x.estimated])).toEqual([
      ['b', 720, true], ['c', 650, false], ['a', 450, true],
    ]);
  });
});

describe('마이너스통장 단계', () => {
  it('모으기: 플러스 잔액, 쓸 수 있는 돈 = 잔액 + 한도', () => {
    expect(minusAccountView({ limit: 10_000_000, balance: 1_000_000, goal: 5_000_000 }))
      .toEqual({ phase: 'saving', usable: 11_000_000, debt: 0, savings: 1_000_000, toGoal: 4_000_000 });
  });
  it('음수 잔액은 부채', () => {
    expect(minusAccountView({ limit: 10_000_000, balance: -3_000_000, goal: 5_000_000 }))
      .toEqual({ phase: 'repaying', usable: 7_000_000, debt: 3_000_000, savings: 0, toGoal: 8_000_000 });
  });
});

describe('순자산 = 매매가 − 보증금 − 대출 ± 마통 잔액', () => {
  const properties = [{ marketValue: 300_000_000, deposit: 20_000_000 }, { marketValue: 100_000_000, deposit: 5_000_000 }];
  it('마통 플러스는 더하고 음수는 뺀다', () => {
    expect(netWorth({ properties, loanBalances: [100_000_000, 50_000_000], minusBalance: 2_000_000 })).toBe(227_000_000);
    expect(netWorth({ properties, loanBalances: [100_000_000, 50_000_000], minusBalance: -2_000_000 })).toBe(223_000_000);
  });
});

describe('은퇴 목표 페이스 (§3.5)', () => {
  const base = { totalDebt: 100_000_000, savingsTarget: 50_000_000, currentSavings: 0, retireMonth: '2031-02', resumeMonth: '2027-01' };
  it('필요 월 페이스 = 남은 금액 ÷ 재개월~은퇴월 개월 수 (올림)', () => {
    const r = retirementPace({ ...base, thisMonth: '2027-01', actualMonthly: 3_000_000 });
    expect(r.months).toBe(50);
    expect(r.requiredMonthly).toBe(3_000_000);
    expect([r.status, r.ratioPct]).toEqual(['ok', 100]);
  });
  it('80% 이상 주의, 미만 위험', () => {
    expect(retirementPace({ ...base, thisMonth: '2027-01', actualMonthly: 2_400_000 }).status).toBe('warn');
    expect(retirementPace({ ...base, thisMonth: '2027-01', actualMonthly: 2_399_999 }).status).toBe('alarm');
  });
  it('재개 이후엔 이번 달부터 다시 계산', () => {
    expect(retirementPace({ ...base, thisMonth: '2029-01', actualMonthly: 0 }).months).toBe(26);
  });
  it('상환 중지 기간은 정보(목돈 준비 중)', () => {
    expect(retirementPace({ ...base, thisMonth: '2026-12', actualMonthly: 0 }).status).toBe('info');
  });
  it('이미 달성했으면 필요 0, 정상', () => {
    const r = retirementPace({ ...base, totalDebt: 0, currentSavings: 60_000_000, thisMonth: '2028-01', actualMonthly: 0 });
    expect([r.requiredMonthly, r.status]).toEqual([0, 'ok']);
  });
});
