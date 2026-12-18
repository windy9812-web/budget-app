/**
 * 세금&범칙금 자동 분류(사용자 결정 2026-12). 지역명은 개인 정보가 될 수 있어 목록으로 두지 않고 모양으로 찾는다.
 * - 종류를 알 수 있으면 그 종류(재산세·자동차세 등), 모르면 '기타 세금' → 사용자가 앱에서 고친다.
 */
/** 화면 이름(내부 대분류 값은 '세금' 그대로). */
export const TAX_LABEL = '세금&범칙금';

export const TAX_TYPES = ['재산세', '토지세', '자동차세', '주민세', '종합소득세', '범칙금·과태료', '기타 세금'] as const;
export type TaxType = (typeof TAX_TYPES)[number];

/** 종류가 드러나는 낱말 → 종류(앞에서부터 먼저 맞는 것). */
const KIND: [RegExp, TaxType][] = [
  [/경찰청|경찰서|범칙금|과태료/, '범칙금·과태료'],
  [/토지/, '토지세'],
  [/재산/, '재산세'],
  [/자동차세/, '자동차세'],
  [/주민세/, '주민세'],
  [/소득세/, '종합소득세'],
];

/** 카드 가맹점·은행 상대방 어디서나 세금으로 볼 낱말. */
const STRONG = /경찰청|경찰서|범칙금|과태료|지방세|국세|세입|위택스|세무서|국고|재산세|자동차세|주민세|소득세|취득세/;
/** 은행 이체 상대방에서만: 지자체 납부(예: 'OO구（이름）', '이름（OO시）', '농협OO구', 'OO시청', '서울재산…'). */
const REGION = [
  /^[가-힣]{2,8}(특별시|광역시|시|군|구)[(（]/,
  /[(（][가-힣]{2,8}(시|군|구)[)）]$/,
  /^농협[가-힣]{2,8}(시|군|구)$/,
  /^[가-힣]{1,8}(시|군|구)청/,
  /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)[(（]?(재산|토지|자동차|주민|지방)/,
];

const kindOf = (s: string): TaxType => KIND.find(([re]) => re.test(s))?.[1] ?? '기타 세금';

/** 세금이면 종류, 아니면 undefined. source: 카드 가맹점은 강한 낱말만, 은행 상대방은 지자체 모양까지. */
export function taxCategory(name: string, source: 'card' | 'bank'): TaxType | undefined {
  const s = name.normalize('NFKC').replace(/\s+/g, '');
  if (!s) return undefined;
  if (STRONG.test(s) || (source === 'bank' && REGION.some((re) => re.test(s)))) return kindOf(s);
  return undefined;
}
