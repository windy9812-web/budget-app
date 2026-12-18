import { budgetStatus, dailyAllowance, monthlyStats, worstStatus } from './budget';

const P = { days: 30 };
describe('budgetStatus (CLAUDE.md §4)', () => {
  it('상한 0·사용 0 → 비활성, 상한 0인데 사용 → 위험', () => {
    expect(budgetStatus({ ...P, used: 0, cap: 0, kind: 'variable', elapsed: 10 })).toBe('inactive');
    expect(budgetStatus({ ...P, used: 1, cap: 0, kind: 'variable', elapsed: 10 })).toBe('alarm');
  });
  it('고정비·아이생활비는 상한과 정확히 같으면 정상(예정액 납부), 넘으면 위험', () => {
    expect(budgetStatus({ ...P, used: 100_000, cap: 100_000, kind: 'child', elapsed: 1 })).toBe('ok');
    expect(budgetStatus({ ...P, used: 100_001, cap: 100_000, kind: 'child', elapsed: 1 })).toBe('alarm');
  });
  it('변동비는 정확히 100%면 위험', () => {
    expect(budgetStatus({ ...P, used: 100_000, cap: 100_000, kind: 'variable', elapsed: 30 })).toBe('alarm');
  });
  it('정확히 100%는 위험, 99.99%는 주의', () => {
    expect(budgetStatus({ ...P, used: 100_000, cap: 100_000, kind: 'variable', elapsed: 30 })).toBe('alarm');
    expect(budgetStatus({ ...P, used: 99_999, cap: 100_000, kind: 'fixed', elapsed: 30 })).toBe('warn');
  });
  it('정확히 80%는 주의, 그 아래 고정비는 정상(페이스 미적용)', () => {
    expect(budgetStatus({ ...P, used: 80_000, cap: 100_000, kind: 'fixed', elapsed: 1 })).toBe('warn');
    expect(budgetStatus({ ...P, used: 79_999, cap: 100_000, kind: 'fixed', elapsed: 1 })).toBe('ok');
    expect(budgetStatus({ ...P, used: 79_999, cap: 100_000, kind: 'child', elapsed: 1 })).toBe('ok');
  });
  it('변동비는 사용률 > 경과율 + 5%p면 주의 (경계는 정상)', () => {
    // 30일 중 9일 경과 = 30%, 기준 35%
    expect(budgetStatus({ ...P, used: 35_000, cap: 100_000, kind: 'variable', elapsed: 9 })).toBe('ok');
    expect(budgetStatus({ ...P, used: 35_001, cap: 100_000, kind: 'variable', elapsed: 9 })).toBe('warn');
  });
  it('가장 나쁜 상태: 위험 > 주의 > 정보 > 정상 > 비활성', () => {
    expect(worstStatus(['ok', 'warn', 'inactive'])).toBe('warn');
    expect(worstStatus(['info', 'alarm', 'warn'])).toBe('alarm');
    expect(worstStatus(['ok', 'info'])).toBe('info');
    expect(worstStatus([])).toBe('inactive');
  });
});

describe('monthlyStats — 12개월 Avg/Min/Max로 상한 제안', () => {
  it('평균·최소·최대·중앙값, 제안 = 평균 만원 반올림', () => {
    expect(monthlyStats([300_000, 250_000, 410_000, 280_000])).toEqual({
      months: 4, avg: 310_000, min: 250_000, max: 410_000, median: 290_000, suggested: 310_000,
    });
    expect(monthlyStats([123_456, 123_457, 123_458])?.suggested).toBe(120_000);
  });
  it('데이터 없으면 null', () => {
    expect(monthlyStats([])).toBeNull();
  });
});

describe('dailyAllowance — 오늘 포함 남은 날로 나눔', () => {
  it('31일 중 오늘이 21일째, 남은 11일', () => {
    expect(dailyAllowance({ cap: 1_000_000, used: 670_000, days: 31, elapsed: 21 })).toBe(30_000);
  });
  it('초과면 0', () => {
    expect(dailyAllowance({ cap: 100_000, used: 120_000, days: 30, elapsed: 5 })).toBe(0);
  });
});
