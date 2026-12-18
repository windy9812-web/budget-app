import { Circle, CircleCheck, CircleDot, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { STATUS_LABEL, type Status } from '../domain/status';

const ICON: Record<Status, LucideIcon> = {
  ok: CircleCheck, warn: TriangleAlert, alarm: OctagonAlert, info: CircleDot, inactive: Circle,
};

/** 상태 아이콘(모양으로 구분). label을 숨겨도 스크린리더용 이름은 남긴다. */
export function StatusIcon({ status, className = 'i' }: { status: Status; className?: string }) {
  const Icon = ICON[status];
  return <Icon className={className} aria-label={STATUS_LABEL[status]} role="img" />;
}

/** 상태 = 아이콘 + 글자 (색만으로 전달하지 않는다, CLAUDE.md §0-5). */
export function StatusText({ status, text }: { status: Status; text?: string }) {
  return (
    <span className={`st ${status}`}>
      <StatusIcon status={status} />
      <span>{text ?? STATUS_LABEL[status]}</span>
    </span>
  );
}

/** 사용률 막대 + (선택) 오늘 기준 세로선. */
export function Bar({ pct, status, tick, label }: { pct: number; status: Status; tick?: number; label?: string }) {
  return (
    <div className={`bar ${status}`} role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <i style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
      {tick !== undefined && <span className="tick" style={{ left: `${tick}%` }} />}
    </div>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="sec num">
      <h2>{title}{aside && <small>{aside}</small>}</h2>
      <div className="panel">{children}</div>
    </section>
  );
}

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
/** 'YYYY-MM-DD' → '12월 18일 금요일' */
export function longDate(date: string) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${m}월 ${d}일 ${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}요일`;
}
/** 'YYYY-MM-DD' → '12/18' */
export const shortDate = (date: string) => { const [, m, d] = date.split('-').map(Number); return `${m}/${d}`; };
/** 예산 월 키 → '12월분' */
export const monthLabel = (key: string) => `${Number(key.slice(5))}월분`;
