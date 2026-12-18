import 'fake-indexeddb/auto';
import { indexedDbAdapter } from './adapter';

describe('IndexedDB 어댑터', () => {
  it('저장·불러오기·삭제', async () => {
    const db = indexedDbAdapter('test-db');
    expect(await db.load()).toBeNull();
    await db.save({ v: 1, data: { n: 1 } });
    expect(await db.load()).toEqual({ v: 1, data: { n: 1 } });
    await db.clear();
    expect(await db.load()).toBeNull();
  });
});
