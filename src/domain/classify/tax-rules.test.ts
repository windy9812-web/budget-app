import { taxCategory } from './tax-rules';

describe('세금&범칙금 자동 분류', () => {
  it.each([
    ['서울(재산세)', 'bank', '재산세'],
    ['서울재산홍길동', 'bank', '재산세'],
    ['경찰청_홍길동', 'bank', '범칙금·과태료'],
    ['OO경찰서', 'bank', '범칙금·과태료'],
    ['국고_홍길동', 'bank', '기타 세금'],
    ['테스트동남구（홍길동）', 'bank', '기타 세금'],
    ['홍길동（테스트시）', 'bank', '기타 세금'],
    ['농협테스트서북구', 'bank', '기타 세금'],
    ['테스트시청', 'bank', '기타 세금'],
    ['지자체세입금 (카카', 'card', '기타 세금'],
    ['위택스자동차세', 'card', '자동차세'],
  ] as const)('%s (%s) → %s', (name, src, want) => {
    expect(taxCategory(name, src)).toBe(want);
  });
  it.each([
    ['홍길동', 'bank'], ['기업-OO간병', 'bank'], ['한화손OO2건', 'bank'], ['카라반', 'bank'],
    ['OO구（이름）', 'card'], ['롯데시네마 테스트시점', 'card'], ['GS더프레시 테스트구', 'card'], ['문구（할인）', 'bank'],
  ] as const)('%s (%s) → 세금 아님', (name, src) => {
    expect(taxCategory(name, src)).toBeUndefined();
  });
});
