import { useMemo, useState } from 'react';
import { manShort, won } from '../domain/money';
import { demoConfig } from '../data/demo';
import { useApp } from '../state/store';
import { Section, monthLabel } from '../ui/kit';
import { useCapStats } from './useCapStats';
import { useSummary } from './useSummary';

const STEP = 10_000;
const toNum = (v: string) => Number(v.replace(/[^\d]/g, ''));
const floor10k = (v: number) => Math.floor(v / STEP) * STEP;
const ceil10k = (v: number) => Math.ceil(v / STEP) * STEP;

/** 항목별 상한 설정: 12개월 평균·최소·최대를 근거로, 슬라이더 또는 직접 입력. 이번 예산 월부터 적용. */
export function Caps() {
  const caps = useApp((s) => s.caps);
  const setCaps = useApp((s) => s.setCaps);
  const history = useApp((s) => s.capHistory);
  const stats = useCapStats();
  const s = useSummary();
  const editable = caps.filter((c) => c.l1 === '변동비' || c.l1 === '아이생활비');
  const [draft, setDraft] = useState<Record<string, number>>({});
  const value = (l2: string) => draft[l2] ?? caps.find((c) => c.l2 === l2)!.cap;
  const changed = editable.filter((c) => draft[c.l2] !== undefined && draft[c.l2] !== c.cap);

  const varCaps = editable.filter((c) => c.l1 === '변동비');
  const total = varCaps.reduce((a, c) => a + value(c.l2), 0);
  const avgSpend = varCaps.reduce((a, c) => a + (stats[c.l2]?.avg ?? 0), 0);
  const living = demoConfig.allocation.find((a) => a.to === 'living')?.amount ?? 0;
  const room = living - total;
  const used = useMemo(() => Object.fromEntries(s.rows.map((r) => [r.l2, r.used])), [s.rows]);

  const row = (l2: string) => {
    const st = stats[l2];
    const v = value(l2);
    const lo = Math.min(floor10k((st?.min ?? v) * 0.8), floor10k(v));
    const hi = Math.max(ceil10k((st?.max ?? v) * 1.2), ceil10k(v), lo + STEP * 10);
    const cur = caps.find((c) => c.l2 === l2)!.cap;
    return (
      <div className="cap num" key={l2}>
        <div className="h">
          <span className="n">{l2}</span>
          {v !== cur && <span className="chg-mark">{manShort(cur)} → 변경</span>}
          <input inputMode="numeric" aria-label={`${l2} 상한`} value={v.toLocaleString('ko-KR')}
            onChange={(e) => setDraft({ ...draft, [l2]: toNum(e.target.value) })} />
        </div>
        <input type="range" min={lo} max={hi} step={STEP} value={Math.min(hi, Math.max(lo, v))} aria-label={`${l2} 상한 슬라이더`}
          onChange={(e) => setDraft({ ...draft, [l2]: Number(e.target.value) })} />
        <div className="s">
          <span>{st ? `평균 ${manShort(st.avg)} · 최소 ${manShort(st.min)} · 최대 ${manShort(st.max)}` : '지난 기록 없음'} · 이번 달 {manShort(used[l2] ?? 0)}</span>
          {st && st.suggested !== v && <button className="linkbtn" onClick={() => setDraft({ ...draft, [l2]: st.suggested })}>제안 {manShort(st.suggested)}</button>}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="stickytop">
        <header className="top"><h1 className="title">상한 설정</h1><span className="date num">{monthLabel(s.period.key)}부터 적용</span></header>
        <section className="verdict num">
          <div className="q">변동비 상한 합계 · 생활비통장 {manShort(living)} 기준</div>
          <div className="a">{manShort(total)}원 <small>· {room >= 0 ? `${manShort(room)} 여유` : `${manShort(-room)} 초과`}</small></div>
          <div className="vbar" role="meter" aria-valuenow={living ? Math.floor((total * 100) / living) : 0} aria-label="생활비통장 대비 상한 합계">
            <i className={room < 0 ? 'over' : ''} style={{ width: `${living ? Math.min(100, (total * 100) / living) : 0}%` }} />
            <span className="tick" style={{ left: `${living ? Math.min(100, (avgSpend * 100) / living) : 0}%` }} />
          </div>
          <div className="vrow"><span>12개월 평균 지출 <b>{manShort(avgSpend)}</b> (세로선)</span><span>변경 <b>{changed.length}</b>건</span></div>
        </section>
      </div>

      <Section title="변동비" aside="슬라이더 또는 직접 입력 · 만원 단위">
        {varCaps.map((c) => row(c.l2))}
      </Section>
      <Section title="아이생활비">
        {editable.filter((c) => c.l1 === '아이생활비').map((c) => row(c.l2))}
      </Section>
      <p className="demo-note" style={{ marginTop: 12 }}>공과금·관리비·대출이자·세금은 금액 현황만 보는 항목이라 상한을 두지 않아요.</p>

      <Section title="변경 이력" aside={history.length ? `${history.length}건` : undefined}>
        {history.length ? history.map((h, i) => (
          <div className="chg num" key={i}>
            <span className="n">{h.l2}</span><span className="v">{won(h.to)}</span>
            <span className="s">{h.date.slice(5).replace('-', '/')} · {monthLabel(h.month)}부터</span><span className="d">이전 {won(h.from)}</span>
          </div>
        )) : <div className="empty" style={{ padding: 18 }}>아직 바꾼 적이 없어요. 바꾸면 언제 얼마로 바꿨는지 여기에 남아요.</div>}
      </Section>

      {changed.length > 0 && (
        <div className="savebar">
          <div className="in">
            <span>{changed.length}개 항목 변경</span>
            <button className="btn sub" onClick={() => setDraft({})}>되돌리기</button>
            <button className="btn" onClick={() => { setCaps(changed.map((c) => ({ l2: c.l2, cap: draft[c.l2]! }))); setDraft({}); }}>저장</button>
          </div>
        </div>
      )}
    </>
  );
}
