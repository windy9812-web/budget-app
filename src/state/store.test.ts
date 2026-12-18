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
