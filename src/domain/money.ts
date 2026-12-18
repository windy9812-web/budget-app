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

/** 화면용 짧은 표기: 1억 이상 '2억 9,810만', 1만 이상 '16.2만'(100만 이상은 정수), 미만 '4,500원'. 표시 전용 — 계산에 쓰지 않는다. */
export function manShort(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const a = Math.abs(amount);
  if (a < 10_000) return `${sign}${a.toLocaleString('ko-KR')}원`;
  if (a >= 100_000_000) {
    const eok = Math.floor(a / 100_000_000);
    const man = Math.round((a % 100_000_000) / 10_000);
    return `${sign}${eok}억${man ? ` ${man.toLocaleString('ko-KR')}만` : ''}`;
  }
  const v = a / 10_000;
  const shown = v >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
  return `${sign}${shown.toLocaleString('ko-KR')}만`;
}

/** 읽는 금액: '5만 7천원', '2억 5,000만원' (아래 단위는 내림). */
export function koreanWon(amount: number): string {
  const a = Math.max(0, Math.floor(amount));
  if (a >= 100_000_000) {
    const eok = Math.floor(a / 100_000_000);
    const man = Math.floor((a % 100_000_000) / 10_000);
    return `${eok}억${man ? ` ${man.toLocaleString('ko-KR')}만` : ''}원`;
  }
  if (a >= 10_000) {
    const man = Math.floor(a / 10_000);
    const cheon = Math.floor((a % 10_000) / 1_000);
    return `${man.toLocaleString('ko-KR')}만${cheon ? ` ${cheon}천` : ''}원`;
  }
  return `${a.toLocaleString('ko-KR')}원`;
}

/** 부호 붙은 짧은 표기: '+260만', '−300만'(마이너스통장 잔액 등). */
export function signedMan(amount: number): string {
  return amount >= 0 ? `+${manShort(amount)}` : `−${manShort(-amount)}`;
}
