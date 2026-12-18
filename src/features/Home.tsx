import { Banknote, ChevronRight, CircleCheck, Gift, Landmark, Percent, type LucideIcon } from 'lucide-react';
import { LivingRow } from './LivingRow';
import { TAX_LABEL } from '../domain/classify/tax-rules';
import { useMemo, useState } from 'react';
import { budgetMonthOf } from '../domain/period';
import { monthTodo } from '../state/todo';
import { EntrySheet, type EntryType } from './EntrySheet';
import { koreanWon, manShort, signedMan } from '../domain/money';
import { worstStatus, type Status } from '../domain/status';
import type { Tab } from '../app/App';
import { Bar, Section, StatusIcon, StatusText, longDate, monthLabel } from '../ui/kit';
import { useApp } from '../state/store';
import { useAssets } from './useAssets';
import { useSummary } from './useSummary';

export function Home({ go }: { go: (t: Tab) => void }) {
  const today = useApp((s) => s.today);
  const s = useSummary();
  const a = useAssets();
  const v = s.variable;
  const txs = useApp((x) => x.txs);
  const minusBalance = useApp((x) => x.minusBalance);
  const profile = useApp((x) => x.profile);
  const manualIds = profile.loans.filter((l) => l.interestSource === 'manual').map((l) => l.id);
  const todo = useMemo(() => monthTodo(txs, budgetMonthOf(today), manualIds), [txs, today]);
  const [sheet, setSheet] = useState<EntryType | null>(null);
  const salaryLeft = (todo.salary.me.done ? 0 : 1) + (todo.salary.spouse.done ? 0 : 1);
  const items: { type: EntryType; icon: LucideIcon; title: string; sub: string; left: number; doneText?: string }[] = [
    { type: 'salary', icon: Banknote, title: '급여', sub: `나 ${todo.salary.me.done ? '입력됨' : '미입력'} · 배우자 ${todo.salary.spouse.done ? '입력됨' : '미입력'}`, left: salaryLeft },
    { type: 'bonus', icon: Gift, title: '상여금', sub: todo.bonus.count ? `이번 달 ${todo.bonus.count}건 ${manShort(todo.bonus.total)}` : '받은 날 입력', left: 0, doneText: todo.bonus.count ? '입력됨' : undefined },
    { type: 'interest', icon: Percent, title: '대출 이자', sub: `문자로 안 오는 이자 ${manualIds.length}건`, left: todo.interest.pending.length },
    { type: 'tax', icon: Landmark, title: TAX_LABEL, sub: todo.tax.count ? `이번 달 ${todo.tax.count}건 ${manShort(todo.tax.total)}` : '낸 날 입력', left: 0, doneText: todo.tax.count ? '입력됨' : undefined },
  ];
  const overall: Status = worstStatus([...s.alarms.map((r) => r.status), a.pace.status === 'info' ? 'ok' : a.pace.status]);
  const over = v.used >= v.cap;

  return (
    <>
      <div className="stickytop">
      <header className="top">
        <span className="date">{longDate(today)} · {monthLabel(s.period.key)} {s.elapsed}/{s.days}일</span>
        <span className="pill num" aria-label={`위험 ${s.counts.alarm}건, 주의 ${s.counts.warn}건`}>
          <StatusIcon status={overall} />
          <span style={{ color: 'var(--alarm-ink)' }}>위험 {s.counts.alarm}</span>
          <span style={{ color: 'var(--ink-3)' }}>·</span>
          <span style={{ color: 'var(--warn-ink)' }}>주의 {s.counts.warn}</span>
        </span>
      </header>

      <section className="verdict num" aria-label="이번 달 판정">
        <div className="q">이번 달 변동비, 남은 {v.remainingDays}일 동안</div>
        {over
          ? <div className="a">상한을 <em>{manShort(v.used - v.cap)}</em><br />넘었어요</div>
          : <div className="a">하루 <em>{koreanWon(v.daily)}</em>까지<br />쓸 수 있어요</div>}
        <div className="vbar" role="meter" aria-valuenow={v.pct} aria-label="변동비 사용률">
          <i className={over ? 'over' : ''} style={{ width: `${Math.min(100, v.pct)}%` }} />
          <span className="tick" style={{ left: `${s.tickPct}%` }} />
        </div>
        <div className="vrow"><span><b>{manShort(v.used)}</b> 사용 · 상한 {manShort(v.cap)}</span><span>상한 기준 남은 <b>{manShort(v.remaining)}</b></span></div>
        <LivingRow used={v.used} />
        {s.alarms.length > 0 && (
          <div className="evid">
            {s.alarms.slice(0, 3).map((r) => (
              <button key={r.l2} className={r.status} onClick={() => go('budget')}>
                <StatusIcon status={r.status} />
                {r.l2} {r.status === 'alarm' ? '상한 초과' : `${r.pct}%`}
                <span className="r">{r.status === 'alarm' ? `${manShort(r.used)} / ${manShort(r.cap)}` : `남은 ${manShort(r.cap - r.used)}`}</span>
              </button>
            ))}
          </div>
        )}
      </section>
      </div>

      <Section title="목표 계기판" aside={`은퇴까지 D-${a.retireDays.toLocaleString('ko-KR')}`}>
        <button className="press gauge" onClick={() => go('goals')}>
          <div className="g1"><span className="n">마이너스통장</span><StatusText status={minusBalance >= 0 ? 'info' : 'warn'} text={minusBalance >= 0 ? '모으는 중' : '빌려 쓰는 중'} />
            <span className="v">{signedMan(minusBalance)}<small>/ {manShort(profile.minus.goal)}</small></span></div>
          <Bar pct={a.minus.pct} status="info" label="마이너스통장 목표 진행률" />
          <div className="g2"><span>{a.minus.daysLeft}일 남음 · 하루 {manShort(a.minus.dailyNeeded)}</span><span>쓸 수 있는 돈 {manShort(a.minus.usable)}</span></div>
        </button>
        <button className="press gauge" onClick={() => go('goals')}>
          <div className="g1"><span className="n">은퇴 목표 페이스</span>
            <StatusText status={a.pace.status} text={a.pace.status === 'info' ? '상환 재개 전' : undefined} />
            <span className="v">{a.pace.ratioPct}<small>%</small></span></div>
          <Bar pct={a.pace.ratioPct} status={a.pace.status} tick={100 * 0.8} label="필요 페이스 대비" />
          <div className="g2"><span>필요 월 {manShort(a.pace.requiredMonthly)}</span><span>예상 월 {manShort(profile.actualMonthly)}</span></div>
        </button>
        <button className="press gauge" onClick={() => go('goals')}>
          <div className="g1"><span className="n">부채</span><span className="v">{manShort(a.debt.total)}</span></div>
          <Bar pct={a.debt.pct} status="ok" label="상환률" />
          <div className="g2"><span>{manShort(a.debt.repaid)} 갚음 ({a.debt.pct}%)</span><span>순자산 {manShort(a.netWorth)}</span></div>
        </button>
      </Section>

      <Section title="할 일 · 직접 입력" aside={todo.pendingCount ? `남은 ${todo.pendingCount}건` : '이번 달 완료'}>
        {items.map(({ type, icon: Icon, title, sub, left, doneText }) => (
          <button key={type} className="press todo" onClick={() => setSheet(type)}>
            <span className="ico"><Icon className="i" aria-hidden /></span>
            <span className="t">{title}<small>{sub}</small></span>
            {left > 0 ? <span className="c todo-left num">{left}건 남음</span>
              : (type === 'salary' || type === 'interest' || doneText) ? <span className="c done"><CircleCheck className="i" aria-hidden />{doneText ?? '완료'}</span>
              : <span className="c todo-left">입력</span>}
            <ChevronRight className="i chev" aria-hidden />
          </button>
        ))}
      </Section>
      {sheet && <EntrySheet type={sheet} onClose={() => setSheet(null)} />}
    </>
  );
}
