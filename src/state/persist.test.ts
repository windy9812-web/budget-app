import { memoryAdapter } from '../data/adapter';
import { createAppStore } from './store';
import { hydrate, startPersist } from './persist';

describe('기기 저장: 불러오기·자동 저장', () => {
  it('저장본이 없으면 데모 상태 그대로', async () => {
    const s = createAppStore('2026-12-18');
    const before = s.getState().txs.length;
    expect(await hydrate(s, memoryAdapter())).toEqual({ loaded: false });
    expect(s.getState().txs.length).toBe(before);
  });
  it('바꾸면 저장되고, 새로 연 앱에서 그대로 불러온다', async () => {
    const db = memoryAdapter();
    const a = createAppStore('2026-12-18');
    const p = startPersist(a, db, { debounceMs: 0 });
    a.getState().setMinusBalance(-1_200_000, '2026-12-18');
    a.getState().addRepayment({ loanId: 'me-bank', amount: 1_000_000, date: '2026-12-18' });
    await p.flush();
    expect(p.status().lastSavedAt).not.toBeNull();
    p.stop();

    const b = createAppStore('2026-12-18');
    expect(await hydrate(b, db)).toEqual({ loaded: true });
    expect(b.getState().minusBalance).toBe(-1_200_000);
    expect(b.getState().repayments).toEqual([{ loanId: 'me-bank', amount: 1_000_000, date: '2026-12-18' }]);
    expect(b.getState().txs.length).toBe(a.getState().txs.length);
  });
  it('연속으로 바꿔도 첫 변경 후 정해진 시간 안에 저장된다(계속 미뤄지지 않음)', async () => {
    vi.useFakeTimers();
    try {
      const db = memoryAdapter();
      const s = createAppStore('2026-12-18');
      const p = startPersist(s, db, { debounceMs: 300 });
      for (let i = 1; i <= 5; i++) { s.getState().setMinusBalance(i * 10_000, '2026-12-18'); await vi.advanceTimersByTimeAsync(100); }
      const saved = (await db.load()) as { data: { minusBalance: number } } | null;
      expect(saved?.data.minusBalance).toBeGreaterThanOrEqual(30_000);
      p.stop();
    } finally { vi.useRealTimers(); }
  });
  it('저장본이 손상되면 불러오지 않고, 덮어쓰지도 않는다', async () => {
    const db = memoryAdapter({ v: 2, data: { txs: 'broken' } });
    const s = createAppStore('2026-12-18');
    expect(await hydrate(s, db)).toEqual({ loaded: false, error: 'corrupt' });
    const p = startPersist(s, db, { debounceMs: 0 });
    s.getState().setMinusBalance(0, '2026-12-18');
    await p.flush();
    expect(await db.load()).toEqual({ v: 2, data: { txs: 'broken' } });
    expect(p.status().error).toMatch(/손상/);
    p.stop();
  });
  it('5년보다 오래된 기록은 불러올 때 정리된다', async () => {
    const db = memoryAdapter();
    const old = createAppStore('2026-12-18');
    const p = startPersist(old, db, { debounceMs: 0 });
    old.getState().addEntry({ type: 'bonus', amount: 1_000_000, date: '2026-12-01' });
    await p.flush(); p.stop();
    const later = createAppStore('2032-06-01');
    await hydrate(later, db);
    expect(later.getState().txs.some((t) => t.inCategory === '성과급' && t.amount === 1_000_000)).toBe(false);
  });
  it('되돌리기(clear) 후엔 저장본이 없다', async () => {
    const db = memoryAdapter();
    await db.save({ v: 1 });
    await db.clear();
    expect(await db.load()).toBeNull();
  });
});
