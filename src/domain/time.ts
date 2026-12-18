/** 한국 시간(UTC+9, 서머타임 없음) 고정 변환. 기기·컨테이너 TZ와 무관. */
const KST_OFFSET = 9 * 60 * 60 * 1000;

export type KstParts = { y: number; m: number; d: number; hh: number; mm: number };

export function kstEpoch(y: number, m: number, d: number, hh = 0, mm = 0): number {
  return Date.UTC(y, m - 1, d, hh, mm) - KST_OFFSET;
}

export function kstParts(epoch: number): KstParts {
  const t = new Date(epoch + KST_OFFSET);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), hh: t.getUTCHours(), mm: t.getUTCMinutes() };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** epoch → 'YYYY-MM-DD' (KST) */
export function kstDate(epoch: number): string {
  const p = kstParts(epoch);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

export function ymd(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function ym(y: number, m: number): string {
  return `${y}-${pad(m)}`;
}
