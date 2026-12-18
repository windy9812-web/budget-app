/** 돈은 항상 정수(원). */
export function won(amount: number): string {
  return `${amount < 0 ? '-' : ''}${Math.abs(amount).toLocaleString('ko-KR')}원`;
}

/** 만원 단위 반올림(0.5는 올림). */
export function roundTo10k(amount: number): number {
  return Math.round(amount / 10_000) * 10_000;
}

/** '1,234원' 같은 문자열의 숫자만 정수로. */
export function parseWon(text: string): number {
  return Number(text.replace(/[^\d]/g, ''));
}
