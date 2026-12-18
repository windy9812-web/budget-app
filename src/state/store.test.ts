import { createAppStore } from './store';

describe('앱 상태: 1탭 분류와 학습', () => {
  it('분류하면 확정되고, 같은 가맹점 대기 건도 함께 분류된다', () => {
    const s = createAppStore('2026-12-18');
    const pending = s.getState().txs.filter((t) => t.status === 'needs_review' && t.merchant === '주식회사오늘');
    expect(pending.length).toBe(2);
    s.getState().classify(pending[0]!.id, { l1: '변동비', l2: '쇼핑', l3: '기타' });
    const after = s.getState().txs.filter((t) => t.merchant === '주식회사오늘');
    expect(after.every((t) => t.status === 'confirmed' && t.l2 === '쇼핑')).toBe(true);
    expect(s.getState().learned).toEqual([{ match: '주식회사오늘', l1: '변동비', l2: '쇼핑', l3: '기타' }]);
  });
  it('무시하면 ignored', () => {
    const s = createAppStore('2026-12-18');
    const t = s.getState().txs.find((x) => x.status === 'needs_review')!;
    s.getState().ignore(t.id);
    expect(s.getState().txs.find((x) => x.id === t.id)!.status).toBe('ignored');
  });
  it('확정된 거래도 다시 분류할 수 있다(1탭 수정)', () => {
    const s = createAppStore('2026-12-18');
    const t = s.getState().txs.find((x) => x.l2 === '편의점')!;
    s.getState().classify(t.id, { l1: '변동비', l2: '마트' });
    expect(s.getState().txs.find((x) => x.id === t.id)!.l2).toBe('마트');
  });
});

describe('분류 고치기(확정·무시된 거래)', () => {
  const pick = (s: ReturnType<typeof createAppStore>) => s.getState().txs.find((x) => x.status === 'confirmed' && x.l2 === '편의점' && x.merchant)!;
  it('한 건만 바꾸면 그 거래만 바뀌고 학습하지 않는다', () => {
    const s = createAppStore('2026-12-18');
    const t = pick(s);
    const others = s.getState().txs.filter((x) => x.id !== t.id && x.merchant === t.merchant).length;
    s.getState().reclassify(t.id, { l1: '변동비', l2: '마트', l3: '기타' }, false);
    expect(s.getState().txs.find((x) => x.id === t.id)).toMatchObject({ l2: '마트', l3: '기타', status: 'confirmed' });
    expect(s.getState().txs.filter((x) => x.merchant === t.merchant && x.l2 === '편의점').length).toBe(others);
    expect(s.getState().learned).toEqual([]);
  });
  it('같은 가맹점 모두 바꾸면 과거 거래까지 바뀌고 다음부터도 그 분류로 학습한다', () => {
    const s = createAppStore('2026-12-18');
    const t = pick(s);
    s.getState().reclassify(t.id, { l1: '변동비', l2: '마트' }, true);
    const same = s.getState().txs.filter((x) => x.merchant === t.merchant && x.status !== 'ignored');
    expect(same.length).toBeGreaterThan(0);
    expect(same.every((x) => x.l2 === '마트' && x.l3 === undefined && x.status === 'confirmed')).toBe(true);
    expect(s.getState().learned).toEqual([{ match: t.merchant, l1: '변동비', l2: '마트' }]);
  });
  it('무시로 바꾸거나, 무시한 거래를 다시 분류할 수 있다', () => {
    const s = createAppStore('2026-12-18');
    const t = pick(s);
    s.getState().reclassify(t.id, 'ignore', false);
    expect(s.getState().txs.find((x) => x.id === t.id)!.status).toBe('ignored');
    s.getState().reclassify(t.id, { l1: '변동비', l2: '편의점' }, false);
    expect(s.getState().txs.find((x) => x.id === t.id)!.status).toBe('confirmed');
  });
});

describe('직접 입력(급여·상여금·이자·세금)', () => {
  it('입력하면 확정 거래로 추가된다', () => {
    const s = createAppStore('2026-12-18');
    s.getState().addEntry({ type: 'salary', who: 'spouse', amount: 6_500_000, date: '2026-11-21' });
    s.getState().addEntry({ type: 'tax', l2: '자동차세', amount: 230_000, date: '2026-12-16' });
    const added = s.getState().txs.filter((t) => t.source === 'manual' && t.occurredAt >= Date.parse('2026-11-21T00:00:00+09:00'));
    expect(added.find((t) => t.inCategory === '월급-남편')).toMatchObject({ amount: 6_500_000, direction: 'in', status: 'confirmed' });
    expect(added.find((t) => t.l1 === '세금')).toMatchObject({ l2: '자동차세', amount: 230_000, direction: 'out' });
  });
  it('같은 대출의 같은 달 이자는 한 번만(다시 입력하면 바꾼다)', () => {
    const s = createAppStore('2026-12-18');
    s.getState().addEntry({ type: 'interest', loanId: 'me-bank', amount: 190_000, date: '2026-12-10' });
    s.getState().addEntry({ type: 'interest', loanId: 'me-bank', amount: 195_000, date: '2026-12-12' });
    const list = s.getState().txs.filter((t) => t.loanId === 'me-bank' && t.occurredAt >= Date.parse('2026-11-21T00:00:00+09:00'));
    expect(list.map((t) => t.amount)).toEqual([195_000]);
  });
});

describe('5년 보관', () => {
  it('데모 기록은 60개 예산 월 이내만 남는다', () => {
    const s = createAppStore('2026-12-18');
    const oldest = Math.min(...s.getState().txs.map((t) => t.occurredAt));
    expect(oldest).toBeGreaterThanOrEqual(Date.parse('2021-12-21T00:00:00+09:00'));
    expect(oldest).toBeLessThan(Date.parse('2022-01-21T00:00:00+09:00'));
  });
});

describe('상한 설정', () => {
  it('바꾼 항목만 반영되고 변경 이력이 남는다', () => {
    const s = createAppStore('2026-12-18');
    const before = s.getState().caps.find((c) => c.l2 === '배달')!.cap;
    s.getState().setCaps([{ l2: '배달', cap: 180_000 }, { l2: '마트', cap: s.getState().caps.find((c) => c.l2 === '마트')!.cap }]);
    expect(s.getState().caps.find((c) => c.l2 === '배달')!.cap).toBe(180_000);
    expect(s.getState().capHistory).toEqual([{ date: '2026-12-18', month: '2026-11', l2: '배달', from: before, to: 180_000 }]);
  });
});

describe('학습 규칙 삭제', () => {
  it('지우면 목록에서 빠진다(이미 분류된 거래는 그대로)', () => {
    const s = createAppStore('2026-12-18');
    const t = s.getState().txs.find((x) => x.status === 'needs_review' && x.merchant === '모두의가게')!;
    s.getState().classify(t.id, { l1: '변동비', l2: '쇼핑' });
    s.getState().removeLearned('모두의가게');
    expect(s.getState().learned).toEqual([]);
    expect(s.getState().txs.find((x) => x.id === t.id)!.l2).toBe('쇼핑');
  });
});

describe('마이너스통장 현재 잔액 입력', () => {
  it('입력하면 잔액이 바뀌고 이력(날짜·이전·새 잔액)이 남는다', () => {
    const s = createAppStore('2026-12-18');
    const before = s.getState().minusBalance;
    s.getState().setMinusBalance(3_100_000, '2026-12-18');
    expect(s.getState().minusBalance).toBe(3_100_000);
    expect(s.getState().minusHistory[0]).toEqual({ date: '2026-12-18', from: before, to: 3_100_000 });
  });
  it('음수(빌려 쓰는 중)도 입력할 수 있고 한도 밑으로는 못 내려간다', () => {
    const s = createAppStore('2026-12-18');
    s.getState().setMinusBalance(-4_000_000, '2026-12-18');
    expect(s.getState().minusBalance).toBe(-4_000_000);
    expect(() => s.getState().setMinusBalance(-999_000_000, '2026-12-18')).toThrow('한도');
  });
});

describe('상환 입력', () => {
  it('상환하면 기록되고, 잔액보다 많이 갚을 수는 없다', () => {
    const s = createAppStore('2026-12-18');
    s.getState().addRepayment({ loanId: 'me-bank', amount: 500_000, date: '2026-12-18' });
    expect(s.getState().repayments).toEqual([{ loanId: 'me-bank', amount: 500_000, date: '2026-12-18' }]);
    expect(() => s.getState().addRepayment({ loanId: 'me-bank', amount: 999_999_999_999, date: '2026-12-18' })).toThrow(/잔액/);
    expect(() => s.getState().addRepayment({ loanId: 'me-bank', amount: 0, date: '2026-12-18' })).toThrow();
  });
});

describe('내 정보로 시작', () => {
  const real = {
    mode: 'real' as const, retireMonth: '2034-06', resumeMonth: '2027-01', savingsTarget: 50_000_000, actualMonthly: 1_000_000,
    allocation: { utility: 800_000, living: 1_500_000, child: 0 },
    minus: { limit: 5_000_000, goal: 3_000_000, goalDate: '2027-06-30' },
    loans: [{ id: 'l1', name: '테스트대출', owner: '본인' as const, balance: 10_000_000, monthlyInterest: 40_000, interestSource: 'manual' as const }],
    properties: [], openingDebt: 0,
  };
  it('데모 거래·학습·이력을 비우고 프로필을 적용한다', () => {
    const s = createAppStore('2026-12-18');
    expect(s.getState().onboarded).toBe(false);
    s.getState().startReal(real, -1_000_000);
    const st = s.getState();
    expect(st.onboarded).toBe(true);
    expect(st.profile.mode).toBe('real');
    expect(st.txs).toEqual([]);
    expect(st.learned).toEqual([]);
    expect(st.repayments).toEqual([]);
    expect(st.minusBalance).toBe(-1_000_000);
    expect(st.profile.openingDebt).toBe(11_000_000);
  });
  it('마통 한도·상환 잔액은 프로필 기준', () => {
    const s = createAppStore('2026-12-18');
    s.getState().startReal(real, 0);
    expect(() => s.getState().setMinusBalance(-6_000_000, '2026-12-18')).toThrow(/한도/);
    expect(() => s.getState().addRepayment({ loanId: 'l1', amount: 10_000_001, date: '2026-12-18' })).toThrow(/잔액/);
  });
  it('내 정보 수정은 기록을 지키고 기준 부채를 다시 계산한다', () => {
    const s = createAppStore('2026-12-18');
    s.getState().startReal(real, 0);
    s.getState().addEntry({ type: 'bonus', amount: 1_000_000, date: '2026-12-01' });
    s.getState().updateProfile({ ...s.getState().profile, loans: [...real.loans, { ...real.loans[0]!, id: 'l2', balance: 2_000_000 }] });
    expect(s.getState().txs.length).toBe(1);
    expect(s.getState().profile.openingDebt).toBe(12_000_000);
  });
  it('데모 둘러보기', () => {
    const s = createAppStore('2026-12-18');
    s.getState().startDemo();
    expect(s.getState().onboarded).toBe(true);
    expect(s.getState().profile.mode).toBe('demo');
  });
});
