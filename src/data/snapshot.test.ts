import { createAppStore } from '../state/store';
import { parseSnapshot, SNAPSHOT_VERSION, toSnapshot } from './snapshot';

describe('저장본(snapshot)', () => {
  it('저장할 데이터만 담고 today·함수는 뺀다', () => {
    const s = createAppStore('2026-12-18').getState();
    const snap = toSnapshot(s, 1_000);
    expect(snap.v).toBe(SNAPSHOT_VERSION);
    expect(snap.savedAt).toBe(1_000);
    expect(Object.keys(snap.data).sort()).toEqual(['capHistory', 'caps', 'learned', 'minusBalance', 'minusHistory', 'onboarded', 'profile', 'repayments', 'txs']);
    expect(JSON.stringify(snap)).not.toContain('"today"');
  });
  it('JSON 왕복 후 그대로 읽힌다', () => {
    const s = createAppStore('2026-12-18').getState();
    const back = parseSnapshot(JSON.parse(JSON.stringify(toSnapshot(s, 1))));
    expect(back).toEqual(toSnapshot(s, 1).data);
  });
  it('모양이 틀리거나 모르는 버전이면 null', () => {
    const s = createAppStore('2026-12-18').getState();
    const ok = toSnapshot(s, 1);
    expect(parseSnapshot(null)).toBeNull();
    expect(parseSnapshot({ ...ok, v: 99 })).toBeNull();
    expect(parseSnapshot({ ...ok, data: { ...ok.data, txs: 'x' } })).toBeNull();
    expect(parseSnapshot({ ...ok, data: { ...ok.data, minusBalance: 1.5 } })).toBeNull();
  });
});

describe('저장본 v1 → v2 이전', () => {
  it('v1(프로필 없음)은 데모 프로필 + 시작 화면 지난 것으로 읽는다', () => {
    const s = createAppStore('2026-12-18').getState();
    const v2 = toSnapshot(s, 1);
    const { profile: _p, onboarded: _o, ...v1data } = v2.data;
    const back = parseSnapshot({ v: 1, savedAt: 1, data: v1data });
    expect(back?.profile.mode).toBe('demo');
    expect(back?.onboarded).toBe(true);
    expect(back?.txs.length).toBe(s.txs.length);
  });
  it('v2 프로필 모양이 틀리면 null', () => {
    const s = createAppStore('2026-12-18').getState();
    const v2 = toSnapshot(s, 1);
    expect(parseSnapshot({ ...v2, data: { ...v2.data, profile: { mode: 'real' } } })).toBeNull();
  });
});

describe('중분류 이름 변경(주유 → 차량)', () => {
  it('예전 저장본의 거래·상한·학습 규칙·상한 이력이 새 이름으로 읽힌다', () => {
    const s = createAppStore('2026-12-18').getState();
    const snap = JSON.parse(JSON.stringify(toSnapshot(s, 1)).replaceAll('"차량"', '"주유"'));
    snap.data.learned = [{ match: 'OO주유소', l1: '변동비', l2: '주유' }];
    snap.data.capHistory = [{ date: '2026-12-01', month: '2026-11', l2: '주유', from: 1, to: 2 }];
    const back = parseSnapshot(snap)!;
    const all = JSON.stringify([back.txs, back.caps, back.learned, back.capHistory]);
    expect(all).not.toContain('"주유"');
    expect(back.caps.some((c) => c.l2 === '차량')).toBe(true);
    expect(back.learned[0]!.l2).toBe('차량');
    expect(back.capHistory[0]!.l2).toBe('차량');
  });
});
