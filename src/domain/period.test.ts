import { budgetMonthOf, elapsedDays, monthsBetween } from './period';
import { kstEpoch, kstParts } from './time';
import { won, roundTo10k } from './money';

describe('time (KST)', () => {
  it('epoch ↔ KST 날짜/시각은 컨테이너 TZ와 무관하다', () => {
    const t = kstEpoch(2026, 12, 21, 0, 30);
    expect(new Date(t).toISOString()).toBe('2026-12-20T15:30:00.000Z');
    expect(kstParts(t)).toEqual({ y: 2026, m: 12, d: 21, hh: 0, mm: 30 });
  });
});

describe('budgetMonthOf (21일 시작)', () => {
  it('20일은 이전 예산 월', () => {
    expect(budgetMonthOf('2026-12-20')).toEqual({ key: '2026-11', start: '2026-11-21', end: '2026-12-20', days: 30 });
  });
  it('21일은 새 예산 월, 해를 넘긴다', () => {
    expect(budgetMonthOf('2026-12-21')).toEqual({ key: '2026-12', start: '2026-12-21', end: '2027-01-20', days: 31 });
  });
  it('1월 초는 전년 12월분', () => {
    expect(budgetMonthOf('2027-01-05').key).toBe('2026-12');
  });
  it('salaryDay를 바꿀 수 있다', () => {
    expect(budgetMonthOf('2026-12-10', 10).key).toBe('2026-12');
  });
  it('경과일은 시작일 포함', () => {
    const p = budgetMonthOf('2026-12-21');
    expect(elapsedDays(p, '2026-12-21')).toBe(1);
    expect(elapsedDays(p, '2027-01-20')).toBe(31);
    expect(elapsedDays(p, '2027-02-01')).toBe(31);
  });
  it('monthsBetween은 시작월 포함 개월 수', () => {
    expect(monthsBetween('2027-03', '2032-01')).toBe(59);
  });
});

describe('money', () => {
  it('원 표기', () => {
    expect(won(1234567)).toBe('1,234,567원');
    expect(won(-5000)).toBe('-5,000원');
  });
  it('만원 반올림', () => {
    expect(roundTo10k(234_999)).toBe(230_000);
    expect(roundTo10k(235_000)).toBe(240_000);
  });
});
