import { useMemo, useRef, useState } from 'react';
import { manShort } from '../domain/money';
import { monthsBetween } from '../domain/period';
import { demoAssets } from '../data/demo';
import { Bar, Section, StatusText } from '../ui/kit';
import { useAssets } from './useAssets';

/** 축·끝점용: 억 단위 소수 한 자리('1.5억', '0.5억'). */
const eok = (v: number) => (v >= 10_000_000 ? `${(v / 100_000_000).toFixed(1).replace(/\.0$/, '')}억` : manShort(v));
const ymLabel = (ym: string) => `${ym.slice(0, 4)}년 ${Number(ym.slice(5))}월`;
const addMonths = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};

/** 누적 필요선(점선, 기준) vs 예상선(강조색) — 한 축, 끝점 직접 표기, 크로스헤어 툴팁, 표로 보기. */
function PaceChart({ required, actual, from, months }: { required: number; actual: number; from: string; months: number }) {
  const W = 360, H = 210, L = 40, R = 64, T = 14, B = 24;
  const target = required * months;
  const proj = actual * months;
  const max = Math.max(target, proj) * 1.05 || 1;
  const x = (i: number) => L + (i / months) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const step = max > 400_000_000 ? 100_000_000 : 50_000_000;
  const ticks = Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
  const years = Array.from({ length: months + 1 }, (_, i) => i).filter((i) => addMonths(from, i).endsWith('-01'));
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.round(Math.min(months, Math.max(0, ((px - L) / (W - L - R)) * months))));
  };
  const hx = hover !== null ? x(hover) : 0;

  return (
    <div className="chart">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`은퇴까지 누적 필요 ${eok(target)}, 예상 ${eok(proj)}`}
        onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
        {ticks.map((v) => (
          <g key={v}>
            <line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
            <text className="axis" x={L - 6} y={y(v) + 4} textAnchor="end">{v === 0 ? '0' : eok(v)}</text>
          </g>
        ))}
        {years.filter((_, i) => i % 2 === 0).map((i) => (
          <text key={i} className="axis" x={x(i)} y={H - 6} textAnchor="middle">{addMonths(from, i).slice(2, 4)}년</text>
        ))}
        <line x1={x(0)} y1={y(0)} x2={x(months)} y2={y(target)} stroke="var(--ink-3)" strokeWidth={2} strokeDasharray="5 4" />
        <line x1={x(0)} y1={y(0)} x2={x(months)} y2={y(proj)} stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" />
        <text className="lbl sub" x={x(months) + 6} y={y(target) + 4}>필요 {eok(target)}</text>
        <text className="lbl" x={x(months) + 6} y={y(proj) + 4}>예상 {eok(proj)}</text>
        {hover !== null && (
          <g>
            <line x1={hx} x2={hx} y1={T} y2={H - B} stroke="var(--ink-2)" strokeWidth={1} />
            <circle cx={hx} cy={y(actual * hover)} r={4} fill="var(--accent)" stroke="#fff" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="tip num" style={{ left: `${Math.min(62, (hx / W) * 100)}%`, top: 8 }}>
          <div style={{ color: 'var(--ink-3)' }}>{ymLabel(addMonths(from, hover))}</div>
          <div><span className="k" style={{ background: 'var(--accent)' }} /><b>{eok(actual * hover)}</b> 예상</div>
          <div><span className="k" style={{ background: 'var(--ink-3)' }} /><b>{eok(required * hover)}</b> 필요</div>
        </div>
      )}
    </div>
  );
}

export function Plan() {
  const a = useAssets();
  const p = a.pace;
  const from = demoAssets.resumeMonth;
  const months = monthsBetween(from, demoAssets.retireMonth);
  const gap = Math.max(0, p.requiredMonthly - demoAssets.actualMonthly);
  const [table, setTable] = useState(false);
  const rows = useMemo(() => Array.from({ length: Math.ceil(months / 12) }, (_, i) => Math.min(months, (i + 1) * 12)), [months]);
  const savingsPct = Math.floor((Math.max(0, demoAssets.minus.balance) * 100) / demoAssets.savingsTarget);

  return (
    <>
      <div className="stickytop">
      <header className="top"><h1 className="title">은퇴까지</h1><span className="date num">{ymLabel(demoAssets.retireMonth)} · D-{a.retireDays.toLocaleString('ko-KR')}</span></header>
      <section className="verdict num">
        <div className="q">은퇴 목표 페이스 (상환 + 저축)</div>
        <div className="a">필요한 속도의 <em>{p.ratioPct}%</em><br /><small>매달 {manShort(gap)} 더 필요해요</small></div>
        <div className="vbar" role="meter" aria-valuenow={p.ratioPct} aria-label="필요 페이스 대비"><i style={{ width: `${Math.min(100, p.ratioPct)}%` }} /><span className="tick" style={{ left: '80%' }} /></div>
        <div className="vrow"><span>필요 <b>{manShort(p.requiredMonthly)}</b>/월</span><span>예상 <b>{manShort(demoAssets.actualMonthly)}</b>/월</span></div>
        <div className="evid">
          <div className="row"><StatusText status={p.status} text={p.status === 'info' ? `${ymLabel(from)} 상환 재개 전 · 목돈 준비 중` : undefined} /></div>
        </div>
      </section>
      </div>

      <Section title="누적 계획 vs 예상" aside={<button className="linkbtn" onClick={() => setTable(!table)}>{table ? '그래프로 보기' : '표로 보기'}</button>}>
        {table ? (
          <table className="tbl num">
            <thead><tr><th>시점</th><th>필요 누적</th><th>예상 누적</th></tr></thead>
            <tbody>{rows.map((m) => <tr key={m}><td>{addMonths(from, m - 1).replace('-', '.')}</td><td>{eok(p.requiredMonthly * m)}</td><td>{eok(demoAssets.actualMonthly * m)}</td></tr>)}</tbody>
          </table>
        ) : (
          <div>
            <PaceChart required={p.requiredMonthly} actual={demoAssets.actualMonthly} from={from} months={months} />
            <div className="legend"><span><i className="k" />예상(지금 속도)</span><span><i className="k dash" />필요(목표 달성선)</span></div>
          </div>
        )}
      </Section>

      <Section title="목표 2가지">
        <div className="gauge">
          <div className="g1"><span className="n">부채 0</span><span className="v">{a.debt.pct}<small>% 상환</small></span></div>
          <Bar pct={a.debt.pct} status="ok" label="부채 상환률" />
          <div className="g2"><span>남은 부채 {manShort(a.debt.total)}</span><span>마통 음수 포함</span></div>
        </div>
        <div className="gauge">
          <div className="g1"><span className="n">저축 {eok(demoAssets.savingsTarget)}</span><span className="v">{savingsPct}<small>%</small></span></div>
          <Bar pct={savingsPct} status="info" label="저축 목표 진행률" />
          <div className="g2"><span>현재 +{manShort(demoAssets.minus.balance)}</span><span>마이너스통장 잔액 기준</span></div>
        </div>
      </Section>
    </>
  );
}
