import { Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { RETENTION_MONTHS } from '../domain/analysis';
import { kstDate } from '../domain/time';
import { manShort, won } from '../domain/money';
import { useApp } from '../state/store';
import { deviceInfo, resetDeviceData, usePersistStatus } from '../state/device';
import { ImportPanel } from './ImportPanel';
import { SmsPanel } from './SmsPanel';
import { Section, monthLabel } from '../ui/kit';
import { useCapStats } from './useCapStats';
import { useSummary } from './useSummary';

const STEP = 10_000;
const toNum = (v: string) => Number(v.replace(/[^\d]/g, ''));
const floor10k = (v: number) => Math.floor(v / STEP) * STEP;
const ceil10k = (v: number) => Math.ceil(v / STEP) * STEP;

/**
 * 설정: 항목별 상한(12개월 평균·최소·최대 근거, 슬라이더/직접 입력, 이번 예산 월부터 적용·이력),
 * 학습한 분류 규칙, 데이터 보관, 앱 정보.
 */
export function Settings() {
  const caps = useApp((s) => s.caps);
  const setCaps = useApp((s) => s.setCaps);
  const history = useApp((s) => s.capHistory);
  const learned = useApp((s) => s.learned);
  const removeLearned = useApp((s) => s.removeLearned);
  const txs = useApp((s) => s.txs);
  const oldest = txs.length ? kstDate(Math.min(...txs.map((t) => t.occurredAt))) : '';
  const stats = useCapStats();
  const s = useSummary();
  const saved = usePersistStatus();
  const dev = deviceInfo();
  const [confirmReset, setConfirmReset] = useState(false);
  const savedText = saved.error ?? (saved.lastSavedAt
    ? `${new Date(saved.lastSavedAt + 9 * 3_600_000).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ')} 저장됨`
    : dev.hydrate.loaded ? '저장된 내용 불러옴' : dev.hydrate.error === 'unavailable' ? '이 브라우저는 저장 불가' : '바꾸면 자동 저장');
  const editable = caps.filter((c) => c.l1 === '변동비' || c.l1 === '아이생활비');
  const [draft, setDraft] = useState<Record<string, number>>({});
  const value = (l2: string) => draft[l2] ?? caps.find((c) => c.l2 === l2)!.cap;
  const changed = editable.filter((c) => draft[c.l2] !== undefined && draft[c.l2] !== c.cap);

  const varCaps = editable.filter((c) => c.l1 === '변동비');
  const total = varCaps.reduce((a, c) => a + value(c.l2), 0);
  const avgSpend = varCaps.reduce((a, c) => a + (stats[c.l2]?.avg ?? 0), 0);
  const profile = useApp((x) => x.profile);
  const mode = profile.mode;
  const living = profile.allocation.living;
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
        <header className="top"><h1 className="title">설정</h1><span className="date num">상한은 {monthLabel(s.period.key)}부터 적용</span></header>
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

      <Section title="항목별 상한 · 변동비" aside="슬라이더 또는 직접 입력">
        {varCaps.map((c) => row(c.l2))}
      </Section>
      <Section title="항목별 상한 · 아이생활비">
        {editable.filter((c) => c.l1 === '아이생활비').map((c) => row(c.l2))}
      </Section>
      <p className="demo-note" style={{ marginTop: 12 }}>공과금·관리비·대출이자·세금&범칙금은 금액 현황만 보는 항목이라 상한을 두지 않아요.</p>

      <Section title="상한 변경 이력" aside={history.length ? `${history.length}건` : undefined}>
        {history.length ? history.map((h, i) => (
          <div className="chg num" key={i}>
            <span className="n">{h.l2}</span><span className="v">{won(h.to)}</span>
            <span className="s">{h.date.slice(5).replace('-', '/')} · {monthLabel(h.month)}부터</span><span className="d">이전 {won(h.from)}</span>
          </div>
        )) : <div className="empty" style={{ padding: 18 }}>아직 바꾼 적이 없어요. 바꾸면 언제 얼마로 바꿨는지 여기에 남아요.</div>}
      </Section>

      <Section title="학습한 분류 규칙" aside={`${learned.length}개`}>
        {learned.length ? learned.map((r) => (
          <div className="field" key={r.match}>
            <span className="n">{r.match}<small>→ {r.l1} · {r.l2}{r.l3 && r.l3 !== '기타' ? ` · ${r.l3}` : ''}</small></span>
            <button className="iconbtn" onClick={() => removeLearned(r.match)} aria-label={`${r.match} 규칙 삭제`}><Trash2 className="i" /></button>
          </div>
        )) : <div className="empty" style={{ padding: 18 }}>분류 탭에서 한 번 고른 가맹점이 여기에 쌓여요. 다음부터는 자동으로 분류돼요.</div>}
      </Section>

      <Section title="내 정보" aside={mode === 'demo' ? '지금은 데모 데이터' : undefined}>
        {mode === 'demo' ? (
          <div className="field"><span className="n">내 정보로 시작<small>은퇴 목표·분배·마통·대출·부동산을 넣고 빈 가계부로 시작해요</small></span>
            <button className="btn" onClick={() => { location.hash = 'setup'; }}>시작</button></div>
        ) : (
          <div className="field"><span className="n">내 정보 수정<small>은퇴 {profile.retireMonth.replace('-', '.')} · 대출 {profile.loans.length}건 · 부동산 {profile.properties.length}건</small></span>
            <button className="btn sub" onClick={() => { location.hash = 'setup'; }}>수정</button></div>
        )}
      </Section>

      <SmsPanel />

      <Section title="데이터">
        <div className="field"><span className="n">보관 기간<small>오래된 기록은 자동으로 정리돼요</small></span><span className="num" style={{ fontWeight: 600 }}>최근 {RETENTION_MONTHS / 12}년</span></div>
        <div className="field"><span className="n">가장 오래된 기록</span><span className="num" style={{ fontWeight: 600 }}>{oldest.slice(0, 7).replace('-', '년 ')}월</span></div>
        <div className="field"><span className="n">저장 위치<small>서버·클라우드로 보내지 않아요</small></span><span style={{ fontWeight: 600 }}>이 기기</span></div>
        <div className="field" data-testid="save-status"><span className="n">자동 저장<small>{dev.persisted ? '브라우저가 임의로 지우지 않게 설정됨' : '앱 데이터 삭제·브라우저 정리 시 지워질 수 있어요'}</small></span>
          <span className="num" style={{ fontWeight: 600, color: saved.error ? 'var(--status-alarm)' : undefined }}>{savedText}</span></div>
        <ImportPanel />
        {!confirmReset ? (
          <div className="row2"><button className="btn sub" onClick={() => setConfirmReset(true)}>처음 상태로 되돌리기</button></div>
        ) : (
          <div>
            <div className="field"><span className="n">이 기기에 저장된 분류·입력·상한·잔액·상환이 모두 지워지고 처음 상태로 돌아가요.</span></div>
            <div className="row2"><button className="btn sub" onClick={() => setConfirmReset(false)}>취소</button>
              <button className="btn danger" onClick={() => void resetDeviceData()}>모두 지우기</button></div>
          </div>
        )}
        <div className="field"><span className="n">앱 버전</span><span className="num" style={{ fontWeight: 600 }}>v2{mode === 'demo' ? ' 데모' : ''} · {__BUILD__}</span></div>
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
