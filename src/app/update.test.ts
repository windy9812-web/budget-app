import { reloadUrl, shouldReload } from './update';

describe('새 버전 자동 새로고침', () => {
  it('빌드가 다르고 아직 시도 안 했으면 새로고침', () => {
    expect(shouldReload('2026-12-18 13:19', '2026-12-18 13:40', null)).toBe(true);
  });
  it('같은 빌드거나, 이미 그 빌드로 시도했으면(무한 새로고침 방지) 안 함', () => {
    expect(shouldReload('2026-12-18 13:40', '2026-12-18 13:40', null)).toBe(false);
    expect(shouldReload('2026-12-18 13:19', '2026-12-18 13:40', '2026-12-18 13:40')).toBe(false);
    expect(shouldReload('x', undefined, null)).toBe(false);
  });
  it('?v=를 붙이되 다른 주소값(today)과 화면(#)은 유지', () => {
    expect(reloadUrl('https://a.io/budget-app/v2/?today=2026-12-18#goals', '2026-12-18 13:40'))
      .toBe('https://a.io/budget-app/v2/?today=2026-12-18&v=202612181340#goals');
  });
});
