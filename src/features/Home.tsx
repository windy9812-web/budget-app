import { ChevronRight, Inbox, Percent } from 'lucide-react';
import { koreanWon, manShort } from '../domain/money';
import { worstStatus, type Status } from '../domain/status';
import { demoAssets } from '../data/demo';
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
  const manualInterest = demoAssets.loans.filter((l) => l.interestSource === 'manual').length;
  const overall: Status = worstStatus([...s.alarms.map((r) => r.status), a.pace.status === 'info' ? 'ok' : a.pace.status]);
  const over = v.used >= v.cap;

  return (
    <>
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
        <div className="vrow"><span><b>{manShort(v.used)}</b> 사용 · 상한 {manShort(v.cap)}</span><span>남은 <b>{manShort(v.remaining)}</b></span></div>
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

      <Section title="목표 계기판" aside={`은퇴까지 D-${a.retireDays.toLocaleString('ko-KR')}`}>
        <button className="press gauge" onClick={() => go('goals')}>
          <div className="g1"><span className="n">마이너스통장</span><StatusText status="info" text="모으는 중" />
            <span className="v">+{manShort(demoAssets.minus.balance)}<small>/ {manShort(demoAssets.minus.goal)}</small></span></div>
          <Bar pct={a.minus.pct} status="info" label="마이너스통장 목표 진행률" />
          <div className="g2"><span>{a.minus.daysLeft}일 남음 · 하루 {manShort(a.minus.dailyNeeded)}</span><span>쓸 수 있는 돈 {manShort(a.minus.usable)}</span></div>
        </button>
        <button className="press gauge" onClick={() => go('plan')}>
          <div className="g1"><span className="n">은퇴 목표 페이스</span>
            <StatusText status={a.pace.status} text={a.pace.status === 'info' ? '상환 재개 전' : undefined} />
            <span className="v">{a.pace.ratioPct}<small>%</small></span></div>
          <Bar pct={a.pace.ratioPct} status={a.pace.status} tick={100 * 0.8} label="필요 페이스 대비" />
          <div className="g2"><span>필요 월 {manShort(a.pace.requiredMonthly)}</span><span>예상 월 {manShort(demoAssets.actualMonthly)}</span></div>
        </button>
        <button className="press gauge" onClick={() => go('goals')}>
          <div className="g1"><span className="n">부채</span><span className="v">{manShort(a.debt.total)}</span></div>
          <Bar pct={a.debt.pct} status="ok" label="상환률" />
          <div className="g2"><span>{manShort(a.debt.repaid)} 갚음 ({a.debt.pct}%)</span><span>순자산 {manShort(a.netWorth)}</span></div>
        </button>
      </Section>

      <Section title="할 일" aside={`${(s.reviewCount > 0 ? 1 : 0) + (manualInterest > 0 ? 1 : 0)}건`}>
        {s.reviewCount > 0 ? (
          <button className="press todo" onClick={() => go('inbox')}>
            <span className="ico"><Inbox className="i" aria-hidden /></span>
            <span className="t">분류 대기<small>모르는 가맹점·계좌 출금</small></span>
            <span className="c num">{s.reviewCount}</span><ChevronRight className="i chev" aria-hidden />
          </button>
        ) : (
          <div className="todo"><span className="ico"><Inbox className="i" aria-hidden /></span><span className="t">분류 대기 없음<small>새 문자가 오면 자동으로 분류해요</small></span></div>
        )}
        <button className="press todo" onClick={() => go('inbox')}>
          <span className="ico"><Percent className="i" aria-hidden /></span>
          <span className="t">대출 이자 입력<small>문자로 안 오는 이자 {manualInterest}건</small></span>
          <span className="c num">{manualInterest}</span><ChevronRight className="i chev" aria-hidden />
        </button>
      </Section>
    </>
  );
}
