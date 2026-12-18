import { assetsInputOf, openingDebtOf, parsePercentBp, parseWonInput, validateProfile, type Profile } from './profile';

const p: Profile = {
  mode: 'real', retireMonth: '2035-12', resumeMonth: '2027-03', savingsTarget: 100_000_000, actualMonthly: 1_500_000,
  allocation: { utility: 900_000, living: 1_800_000, child: 100_000 },
  minus: { limit: 10_000_000, goal: 5_000_000, goalDate: '2027-02-28' },
  loans: [
    { id: 'l1', name: 'A은행 신용대출', owner: '본인', balance: 30_000_000, monthlyInterest: 120_000, interestSource: 'manual' },
    { id: 'l2', name: 'B생명 약관대출', owner: '본인', balance: 5_000_000, monthlyInterest: 30_000, interestSource: 'sms', rateBp: 690 },
  ],
  properties: [{ name: 'A아파트', marketValue: 300_000_000, deposit: 20_000_000 }],
  openingDebt: 35_000_000,
};

describe('입력 파싱', () => {
  it('금액: 쉼표·공백 허용, 정수 원', () => {
    expect(parseWonInput('1,000,000')).toBe(1_000_000);
    expect(parseWonInput(' 25000 ')).toBe(25_000);
    expect(parseWonInput('')).toBeNull();
    expect(parseWonInput('12.5')).toBeNull();
    expect(parseWonInput('abc')).toBeNull();
  });
  it('금리 % → bp(정수)', () => {
    expect(parsePercentBp('4.5')).toBe(450);
    expect(parsePercentBp('6.89')).toBe(689);
    expect(parsePercentBp('')).toBeUndefined();
    expect(parsePercentBp('x')).toBeNull();
  });
});

describe('설정 검사', () => {
  it('정상 값이면 오류 없음', () => {
    expect(validateProfile(p, '2026-12-18')).toEqual({});
  });
  it('은퇴월은 이번 달 이후, 상환 재개월은 은퇴월 이전', () => {
    const e = validateProfile({ ...p, retireMonth: '2026-11', resumeMonth: '2036-01' }, '2026-12-18');
    expect(e.retireMonth).toMatch(/이후/);
    expect(e.resumeMonth).toMatch(/은퇴/);
  });
  it('대출: 이름·잔액 필수, 금리 0~30%', () => {
    const e = validateProfile({ ...p, loans: [{ ...p.loans[0]!, name: ' ', balance: 0, rateBp: 3_500 }] }, '2026-12-18');
    expect(Object.keys(e).sort()).toEqual(['loans.0.balance', 'loans.0.name', 'loans.0.rateBp']);
  });
  it('마통: 목표 기한 날짜 형식', () => {
    expect(validateProfile({ ...p, minus: { ...p.minus, goalDate: '2027-13-01' } }, '2026-12-18')['minus.goalDate']).toBeDefined();
  });
  it('음수 금액 거절', () => {
    expect(validateProfile({ ...p, allocation: { ...p.allocation, living: -1 } }, '2026-12-18')['allocation.living']).toBeDefined();
  });
});

describe('자산 계산 입력', () => {
  it('기준 부채 = Σ대출 + 마통 음수', () => {
    expect(openingDebtOf(p.loans, -2_000_000)).toBe(37_000_000);
    expect(openingDebtOf(p.loans, 1_000_000)).toBe(35_000_000);
  });
  it('상환을 반영한 대출 잔액·마통 잔액이 들어간다', () => {
    const a = assetsInputOf(p, -1_000_000, [{ loanId: 'l1', amount: 2_000_000, date: '2026-12-18' }]);
    expect(a.loans.map((l) => [l.id, l.balance, l.rateBp])).toEqual([['l1', 28_000_000, undefined], ['l2', 5_000_000, 690]]);
    expect(a.minus.balance).toBe(-1_000_000);
    expect(a.openingDebt).toBe(35_000_000);
  });
});
