import { createAppStore } from '../state/store';
import { BACKUP_APP, parseBackup, summarizeBackup, type Backup } from './backup';
import { demoProfile } from './demo';

const realProfile = { ...demoProfile, mode: 'real' as const, retireMonth: '2033-01' };
const file = (data: Record<string, unknown>): unknown => ({ app: BACKUP_APP, v: 2, savedAt: 1, data });
const tx = (id: string, amount: number, date: string) => ({
  id, amount, occurredAt: Date.parse(`${date}T12:00:00+09:00`), kind: 'manual', source: 'manual', direction: 'in',
  status: 'confirmed', timeSource: 'received', inCategory: '월급-나',
});

describe('가져오기 파일 검사', () => {
  it('앱 표시·버전이 맞고 들어 있는 부분만 읽는다', () => {
    const b = parseBackup(file({ txs: [tx('a', 1_000, '2026-11-21')] }));
    expect(b?.txs?.length).toBe(1);
    expect(b?.profile).toBeUndefined();
  });
  it('다른 파일·손상된 값은 거절', () => {
    expect(parseBackup({ hello: 1 })).toBeNull();
    expect(parseBackup(file({ txs: [{ id: 'x', amount: 1.5 }] }))).toBeNull();
    expect(parseBackup(file({ profile: { mode: 'real' } }))).toBeNull();
    expect(parseBackup(file({}))).toBeNull();
  });
  it('요약: 거래 건수·기간·상한·내 정보', () => {
    const b = parseBackup(file({ txs: [tx('a', 1, '2025-01-21'), tx('b', 1, '2026-11-21')], caps: [{ l1: '변동비', l2: '마트', cap: 400_000 }], profile: realProfile, minusBalance: 0 })) as Backup;
    expect(summarizeBackup(b)).toEqual({ txs: { count: 2, from: '2025-01', to: '2026-11' }, caps: 1, profile: { retireMonth: '2033-01', loans: realProfile.loans.length, properties: realProfile.properties.length } });
  });
});

describe('가져오기 적용', () => {
  it('데모 상태에서 가져오면 데모 기록을 지우고 파일 내용으로 시작한다', () => {
    const s = createAppStore('2026-12-18');
    const b = parseBackup(file({ txs: [tx('a', 7_000_000, '2026-11-21')], profile: realProfile, minusBalance: 1_000_000 })) as Backup;
    s.getState().importBackup(b, { txs: true, caps: true, profile: true });
    const st = s.getState();
    expect(st.txs.map((t) => t.id)).toEqual(['a']);
    expect(st.profile.mode).toBe('real');
    expect(st.profile.retireMonth).toBe('2033-01');
    expect(st.minusBalance).toBe(1_000_000);
    expect(st.onboarded).toBe(true);
    expect(st.learned).toEqual([]);
  });
  it('실제 모드에서 내 정보를 빼고 가져오면 내 정보·마통 잔액은 그대로', () => {
    const s = createAppStore('2026-12-18');
    s.getState().startReal({ ...realProfile, retireMonth: '2034-06' }, 500_000);
    const b = parseBackup(file({ txs: [tx('a', 1, '2026-11-21')], caps: [{ l1: '변동비', l2: '마트', cap: 400_000 }], profile: realProfile, minusBalance: 9 })) as Backup;
    s.getState().importBackup(b, { txs: true, caps: true, profile: false });
    const st = s.getState();
    expect(st.profile.retireMonth).toBe('2034-06');
    expect(st.minusBalance).toBe(500_000);
    expect(st.caps).toEqual([{ l1: '변동비', l2: '마트', cap: 400_000 }]);
    expect(st.txs.length).toBe(1);
  });
  it('5년보다 오래된 거래는 정리된다', () => {
    const s = createAppStore('2026-12-18');
    const b = parseBackup(file({ txs: [tx('old', 1, '2020-01-21'), tx('new', 1, '2026-11-21')] })) as Backup;
    s.getState().importBackup(b, { txs: true, caps: false, profile: false });
    expect(s.getState().txs.map((t) => t.id)).toEqual(['new']);
  });
});

describe('가져오기 파일의 예전 이름(주유)', () => {
  it('차량으로 바꿔 읽는다', () => {
    const b = parseBackup({ app: 'retire-ledger', v: 1, savedAt: 1, data: {
      txs: [{ id: 'a', amount: 1000, occurredAt: 1, status: 'confirmed', l1: '변동비', l2: '주유' }],
      caps: [{ l1: '변동비', l2: '주유', cap: 10000 }] } })!;
    expect(b.txs![0]!.l2).toBe('차량');
    expect(b.caps![0]!.l2).toBe('차량');
  });
});
