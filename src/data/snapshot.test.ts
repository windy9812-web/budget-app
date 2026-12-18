import { createAppStore } from '../state/store';
import { parseSnapshot, SNAPSHOT_VERSION, toSnapshot } from './snapshot';

describe('저장본(snapshot)', () => {
  it('저장할 데이터만 담고 today·함수는 뺀다', () => {
    const s = createAppStore('2026-12-18').getState();
    const snap = toSnapshot(s, 1_000);
    expect(snap.v).toBe(SNAPSHOT_VERSION);
    expect(snap.savedAt).toBe(1_000);
    expect(Object.keys(snap.data).sort()).toEqual(['capHistory', 'caps', 'learned', 'minusBalance', 'minusHistory', 'repayments', 'txs']);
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
