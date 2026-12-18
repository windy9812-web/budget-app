/** 전 앱 공통 상태 언어(CLAUDE.md §6.2). 색은 반드시 아이콘+텍스트와 함께. */
export type Status = 'ok' | 'warn' | 'alarm' | 'info' | 'inactive';

const SEVERITY: Record<Status, number> = { alarm: 4, warn: 3, info: 2, ok: 1, inactive: 0 };

export const STATUS_LABEL: Record<Status, string> = {
  ok: '정상', warn: '주의', alarm: '위험', info: '정보', inactive: '비활성',
};

export function worstStatus(list: Status[]): Status {
  return list.reduce<Status>((w, s) => (SEVERITY[s] > SEVERITY[w] ? s : w), 'inactive');
}
