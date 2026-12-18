import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { changeReport, sinceFirstData, monthKeys, monthlySeries, yearlyTotalsTrimmed, RETENTION_MONTHS, type MonthTotals } from '../domain/analysis';
import { manShort } from '../domain/money';
import { budgetMonthOf } from '../domain/period';
import { kstDate } from '../domain/time';
import { useApp } from '../state/store';
import { Section, monthLabel } from '../ui/kit';

const RANGES = [{ label: '1년', n: 12 }, { label: '3년', n: 36 }, { label: '5년', n: RETENTION_MONTHS - 1 }];
const VARIABLE_L2 = ['마트', '카페&외식', '배달', '쇼핑', '편의점', '차량', '교통', '의료', '문화'];
type Metric = { id: string; label: string; get: (m: MonthTotals) => number };
const METRICS: Metric[] = [
  { id: 'var', label: '변동비 전체', get: (m) => m.변동비 },
  ...VARIABLE_L2.map((l2) => ({ id: l2, label: l2, get: (m: MonthTotals) => m.byL2[l2] ?? 0 })),
  { id: '관리비', label: '관리비', get: (m) => m.byL2['관리비'] ?? 0 },
  { id: '공과금', label: '공과금', get: (m) => m.byL2['공과금'] ?? 0 },
  { id: 'income', label: '수입', get: (m) => m.income },
];
const man = (v: number) => Math.round(v / 10_000).toLocaleString('ko-KR');
const ymText = (key: string) => `${key.slice(2, 4)}.${key.slice(5)}`;

function Delta({ v, pct }: { v: number; pct?: number }) {
  const Icon = v > 0 ? TrendingUp : v < 0 ? TrendingDown : Minus;
  const word = v > 0 ? '증가' : v < 0 ? '감소' : '같음';
  return (
    <span className={`d num${v > 0 ? ' up' : ''}`} aria-label={`평균보다 ${word} ${manShort(Math.abs(v))}`}>
      <Icon className="i" aria-hidden />{v > 0 ? '+' : v < 0 ? '−' : ''}{manShort(Math.abs(v))}{pct !== undefined && pct !== 0 ? ` (${pct > 0 ? '+' : ''}${pct}%)` : ''}
    </span>
  );
}

/** 월별 막대(단일 계열) + 기간 평균 점선. 막대마다 호버·포커스 툴팁. */
function MonthBars({ series, get, label, overIsBad }: { series: MonthTotals[]; get: (m: MonthTotals) => number; label: string; overIsBad: boolean }) {
  const W = 360, H = 190, L = 52, R = 20, T = 12, B = 24;
  const vals = series.map(get);
  const base = sinceFirstData(vals);
  const avg = base.length ? Math.round(base.reduce((a, b) => a + b, 0) / base.length) : 0;
  // 보기 좋은 눈금(1·2·5 × 10^k)
  const raw = Math.max(...vals, avg, 1) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((v) => v >= raw)!;
  const max = step * 3;
  const slot = (W - L - R) / Math.max(1, vals.length);
  const bw = Math.max(1.5, slot - 2);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const ticks = [0, step, step * 2, step * 3];
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const every = vals.length > 36 ? 12 : vals.length > 12 ? 6 : 3;

  return (
    <div className="chart" ref={ref} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} 월별, 평균 ${manShort(avg)}`}>
        {ticks.map((v) => (
          <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
            <text className="axis" x={L - 6} y={y(v) + 4} textAnchor="end">{v === 0 ? '0' : manShort(v)}</text></g>
        ))}
        {vals.map((v, i) => {
          const h = Math.max(0, y(0) - y(Math.max(0, v)));
          return (
            <g key={series[i]!.key}>
              <rect className={`bar-m${overIsBad && v > avg ? ' over' : ''}${hover !== null && hover !== i ? ' dim' : ''}`} x={L + i * slot + 1} y={y(0) - h} width={bw} height={h} rx={Math.min(2, bw / 2)} />
              <rect className="hit" x={L + i * slot} y={T} width={slot} height={H - T - B} tabIndex={0}
                aria-label={`${monthLabel(series[i]!.key)} ${manShort(v)}${overIsBad && v > avg ? ', 평균 초과' : ''}`}
                onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
            </g>
          );
        })}
        <line x1={L} x2={W - R} y1={y(avg)} y2={y(avg)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
        {series.map((m, i) => (i % every === every - 1 || i === series.length - 1) && (
          <text key={m.key} className="axis" x={L + i * slot + slot / 2} y={H - 6} textAnchor="middle">{ymText(m.key)}</text>
        ))}
      </svg>
      <div className="legend num" style={{ paddingTop: 6 }}><span><i className="k" style={{ borderTopWidth: 6, width: 8, borderRadius: 2 }} />{overIsBad ? '평균 이하' : label}</span>{overIsBad && <span><i className="k" style={{ borderTopWidth: 6, width: 8, borderRadius: 2, borderTopColor: 'var(--alarm)' }} />평균 초과</span>}<span><i className="k dash" style={{ borderTopColor: 'var(--ink-2)' }} />평균 {manShort(avg)}</span></div>
      {hover !== null && (
        <div className="tip num" style={{ left: `${Math.min(64, Math.max(4, ((L + hover * slot) / W) * 100 - 10))}%`, top: 4 }}>
          <div style={{ color: 'var(--ink-3)' }}>{series[hover]!.key.slice(0, 4)}년 {monthLabel(series[hover]!.key)}</div>
          <div><b>{manShort(vals[hover]!)}</b> · 평균 대비 {vals[hover]! >= avg ? '+' : '−'}{manShort(Math.abs(vals[hover]! - avg))}{overIsBad && vals[hover]! > avg ? ' (초과)' : ''}</div>
        </div>
      )}
    </div>
  );
}

export function Analysis() {
  const today = useApp((s) => s.today);
  const txs = useApp((s) => s.txs);
  const [range, setRange] = useState(RANGES[0]!.n);
  const [metric, setMetric] = useState(METRICS[0]!);
  const [table, setTable] = useState(false);

  const current = budgetMonthOf(today).key;
  const anchor = monthKeys(current, 2)[0]!; // 마지막으로 끝난 예산 월
  const all = useMemo(() => monthlySeries(txs, monthKeys(anchor, RETENTION_MONTHS - 1)), [txs, anchor]);
  const shown = all.slice(-range);
  const last13 = all.slice(-13);
  const changes = useMemo(() => changeReport(last13, [...VARIABLE_L2, '관리비', '공과금']), [last13]);
  const varPrev = sinceFirstData(last13.slice(0, -1).map((m) => m.변동비));
  const varAvg = varPrev.length ? Math.round(varPrev.reduce((a, v) => a + v, 0) / varPrev.length) : 0;
  const anchorM = last13[last13.length - 1]!;
  const varPct = varAvg ? Math.trunc(((anchorM.변동비 - varAvg) * 100) / varAvg) : 0;
  const years = yearlyTotalsTrimmed(all).reverse();
  const cur = budgetMonthOf(today);
  const periodStart = cur.start;
  const hasPast = useMemo(() => txs.some((t) => t.status !== 'ignored' && kstDate(t.occurredAt) < periodStart), [txs, periodStart]);

  if (!hasPast) {
    return (
      <>
        <div className="stickytop">
          <header className="top"><h1 className="title">분석</h1><span className="date num">끝난 달 기준</span></header>
          <section className="verdict num">
            <div className="q">이전 12개월 평균과 비교</div>
            <div className="a">아직 분석할<br />기록이 없어요</div>
          </section>
        </div>
        <div className="sec"><div className="panel empty" data-testid="analysis-empty">
          예산 월(21일~다음 달 20일)이 한 번 끝나면 그 달을 평균과 비교해요.<br />
          기록은 최근 {RETENTION_MONTHS / 12}년까지 이 기기에 쌓여요.
        </div></div>
      </>
    );
  }

  return (
    <>
      <div className="stickytop">
        <header className="top"><h1 className="title">분석</h1><span className="date num">기준 {monthLabel(anchor)} · 끝난 달</span></header>
        <section className="verdict num">
          <div className="q">{monthLabel(anchor)} 변동비 · 이전 12개월 평균과 비교</div>
          {Math.abs(varPct) < 3
            ? <div className="a">평소와 <em>비슷하게</em><br />썼어요</div>
            : <div className="a">평소보다 <em>{Math.abs(varPct)}%</em><br />{varPct > 0 ? '많이 썼어요' : '적게 썼어요'}</div>}
          <div className="vrow"><span><b>{manShort(anchorM.변동비)}</b> · 평균 {manShort(varAvg)}</span><span>수입 <b>{manShort(anchorM.income)}</b></span></div>
          <div className="evid">
            {changes.slice(0, 2).map((c) => (
              <div className="row" key={c.l2}>
                {c.diffAvg > 0 ? <TrendingUp className="i up" aria-hidden /> : <TrendingDown className="i" aria-hidden />}
                {c.l2} 평균보다 {c.diffAvg > 0 ? '많음' : '적음'}
                <span className="r">{c.diffAvg > 0 ? '+' : '−'}{manShort(Math.abs(c.diffAvg))}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="sec num">
        <h2>월별 추이<small><button className="linkbtn" onClick={() => setTable(!table)}>{table ? '그래프로 보기' : '표로 보기'}</button></small></h2>
        <div className="seg" role="group" aria-label="기간" style={{ margin: '0 0 8px' }}>
          {RANGES.map((r) => <button key={r.n} aria-pressed={range === r.n} onClick={() => setRange(r.n)}>{r.label}</button>)}
        </div>
        <div className="panel">
          <div className="chipbar" role="group" aria-label="항목">
            {METRICS.map((m) => <button key={m.id} className="chip" aria-pressed={metric.id === m.id} onClick={() => setMetric(m)}>{m.label}</button>)}
          </div>
          {table ? (
            <table className="tbl num" style={{ marginTop: 8 }}>
              <thead><tr><th>예산 월</th><th>{metric.label}</th></tr></thead>
              <tbody>{[...shown].reverse().map((m) => <tr key={m.key}><td>{monthLabel(m.key)} {m.key.slice(0, 4)}</td><td>{manShort(metric.get(m))}</td></tr>)}</tbody>
            </table>
          ) : <MonthBars series={shown} get={metric.get} label={metric.label} overIsBad={metric.id !== 'income'} />}
          <p className="txhint" style={{ padding: '0 4px 4px' }}>
            진행 중인 {monthLabel(current)}({Number(cur.start.slice(5, 7))}/{Number(cur.start.slice(8))}~{Number(cur.end.slice(5, 7))}/{Number(cur.end.slice(8))})은 끝난 다음 날부터 여기에 들어가요.
          </p>
        </div>
      </section>

      <Section title="항목별 변화" aside={`${monthLabel(anchor)} vs 이전 12개월 평균`}>
        {changes.map((c) => (
          <div className="chg num" key={c.l2}>
            <span className="n">{c.l2}</span><span className="v">{manShort(c.current)}</span>
            <span className="s">평균 {manShort(c.avg)} · 지난달 {manShort(c.prev)}</span><Delta v={c.diffAvg} pct={c.pctVsAvg} />
          </div>
        ))}
      </Section>

      <Section title="연도별 합계" aside="단위 만원">
        <table className="tbl num">
          <thead><tr><th>연도</th><th>변동비</th><th>고정비</th><th>세금&범칙금</th><th>수입</th></tr></thead>
          <tbody>
            {years.map((y) => (
              <tr key={y.year}><td>{y.year}{y.months < 12 && <small style={{ color: 'var(--ink-3)', display: 'block', fontSize: 11 }}>{y.months}개월</small>}</td>
                <td>{man(y.변동비)}</td><td>{man(y.고정비)}</td><td>{man(y.세금)}</td><td>{man(y.income)}</td></tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  );
}
