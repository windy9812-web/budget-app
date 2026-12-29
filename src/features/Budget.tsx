import { useState } from 'react';
import { koreanWon, manShort, won } from '../domain/money';
import { signedAmount, spendSign, type BudgetRow } from '../domain/summary';
import { kstDate } from '../domain/time';
import { useCapStats } from './useCapStats';
import { useApp } from '../state/store';
import { Bar, Section, StatusText, shortDate, monthLabel } from '../ui/kit';
import { useSummary } from './useSummary';
import type { AppTx } from '../data/demo';
import { ReclassifySheet, txName } from './ReclassifySheet';
import { TAX_LABEL } from '../domain/classify/tax-rules';
import { LivingRow } from './LivingRow';

function Row({ r, tick, period }: { r: BudgetRow; tick?: number; period: { start: string; end: string } }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<AppTx | null>(null);
  const [more, setMore] = useState(false);
  const txs = useApp((s) => s.txs);
  const stats = useCapStats()[r.l2];
  const over = r.used > r.cap;
  const recent = open
    ? txs.filter((t) => {
        const d = kstDate(t.occurredAt);
        return t.status === 'confirmed' && t.l1 === r.l1 && t.l2 === r.l2 && spendSign(t) !== 0 && d >= period.start && d <= period.end;
      })
    : [];
  return (
    <div>
      {r.monitored ? (
        <button className="press crow" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="n">{r.l2}{r.status !== 'ok' && r.status !== 'inactive' && <StatusText status={r.status} />}</span>
          <span className={`v${over ? ' over' : ''}`}>{manShort(r.used)}<small> / {manShort(r.cap)}</small></span>
          <Bar pct={r.pct} status={r.status} tick={tick} label={`${r.l2} 사용률`} />
          <span className="s"><span>{stats ? `12개월 평균 ${manShort(stats.avg)}` : r.topL3 ? `${r.topL3} ${r.count}건` : `${r.count}건`}</span><span>{r.pct}%</span></span>
        </button>
      ) : (
        <button className="press crow" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="n">{r.l2}</span>
          <span className="v plain">{r.used ? won(r.used) : '-'}</span>
          <span className="s"><span>{r.count ? `${r.count}건${r.topL3 ? ` · ${r.topL3}` : ''}` : '이번 달 없음'}</span><span className="ref">{r.cap ? `예상 ${manShort(r.cap)}` : ''}</span></span>
        </button>
      )}
      {open && (
        <div className="detail num">
          {stats && (
            <dl>
              <div><dt>12개월 평균</dt><dd>{manShort(stats.avg)}</dd></div>
              <div><dt>최소</dt><dd>{manShort(stats.min)}</dd></div>
              <div><dt>최대</dt><dd>{manShort(stats.max)}</dd></div>
            </dl>
          )}
          {recent.length ? (
            <>
              <ul aria-label="이번 달 거래">
                {recent.slice(0, more ? undefined : 5).map((t) => (
                  <li key={t.id}>
                    {t.source === 'sms' ? (
                      <button className="txbtn" onClick={() => setEdit(t)} aria-label={`${t.merchant ?? t.counterparty ?? '거래'} 분류 고치기`}>
                        <span>{shortDate(kstDate(t.occurredAt))} · {t.merchant ?? t.counterparty}{t.cancel && ' · 취소'}</span><span>{won(signedAmount(t))}</span>
                      </button>
                    ) : <><span>{shortDate(kstDate(t.occurredAt))} · {t.memo ?? '직접 입력'}</span><span>{won(t.amount)}</span></>}
                  </li>
                ))}
              </ul>
              <p className="txhint">{recent.length > 5 && !more ? <button className="linkbtn" onClick={() => setMore(true)}>{recent.length}건 모두 보기</button> : null} 거래를 누르면 분류를 고칠 수 있어요.</p>
            </>
          ) : <p style={{ margin: '8px 0 0' }}>이번 달 거래가 없어요.</p>}
        </div>
      )}
      {edit && <ReclassifySheet t={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

export function Budget() {
  const s = useSummary();
  const v = s.variable;
  const [, sm, sd] = s.period.start.split('-').map(Number);
  const [, em, ed] = s.period.end.split('-').map(Number);
  const group = (l1: BudgetRow['l1']) => s.rows.filter((r) => r.l1 === l1);
  const sum = (rows: BudgetRow[]) => rows.reduce((a, r) => a + r.used, 0);
  const capSum = (rows: BudgetRow[]) => rows.reduce((a, r) => a + r.cap, 0);
  const fixed = group('고정비');
  const child = group('아이생활비');
  const txs = useApp((x) => x.txs);
  const year = s.period.end.slice(0, 4);
  const taxTxs = txs.filter((t) => t.status === 'confirmed' && t.l1 === '세금' && spendSign(t) !== 0 && kstDate(t.occurredAt).startsWith(year))
    .sort((a, b) => b.occurredAt - a.occurredAt);
  const taxYear = taxTxs.reduce((a, t) => a + signedAmount(t), 0);
  const taxByType = [...taxTxs.reduce((m, t) => m.set(t.l2 ?? '기타 세금', (m.get(t.l2 ?? '기타 세금') ?? 0) + signedAmount(t)), new Map<string, number>())];
  const [editTax, setEditTax] = useState<AppTx | null>(null);
  const [taxOpen, setTaxOpen] = useState(false);
  const TAX_PREVIEW = 3;

  return (
    <>
      <div className="stickytop">
      <header className="top">
        <h1 className="title">이번 달</h1>
        <span className="date num">{monthLabel(s.period.key)} · {sm}/{sd} ~ {em}/{ed} · {s.elapsed}/{s.days}일</span>
      </header>
      <section className="verdict num" style={{ paddingBottom: 16 }}>
        <div className="q">변동비 남은 돈</div>
        <div className="a" style={{ marginBottom: 12 }}>{manShort(v.remaining)}{v.remaining >= 10_000 ? '원' : ''} <small>· 하루 {koreanWon(v.daily)}</small></div>
        <div className="vbar" role="meter" aria-valuenow={v.pct} aria-label="변동비 사용률">
          <i className={v.used >= v.cap ? 'over' : ''} style={{ width: `${Math.min(100, v.pct)}%` }} />
          <span className="tick" style={{ left: `${s.tickPct}%` }} />
        </div>
        <div className="vrow"><span><b>{manShort(v.used)}</b> / 상한 {manShort(v.cap)}</span><span>세로선 = 오늘까지 기준</span></div>
        <LivingRow used={v.used} />
      </section>
      </div>
      <Section title="변동비" aside="위험한 순 · 누르면 상세">
        {group('변동비').map((r) => <Row key={r.l2} r={r} tick={s.tickPct} period={s.period} />)}
      </Section>
      <Section title="고정비" aside={`현황 · 합계 ${manShort(sum(fixed))}`}>
        {fixed.map((r) => <Row key={r.l2} r={r} period={s.period} />)}
      </Section>
      <Section title="아이생활비" aside={`${manShort(sum(child))} / ${manShort(capSum(child))}`}>
        {child.map((r) => <Row key={r.l2} r={r} period={s.period} />)}
      </Section>
      <Section title={TAX_LABEL} aside={`${year}년 누적 ${manShort(taxYear)}`}>
        {taxTxs.length ? (
          <>
            <p className="taxsum num">{taxByType.map(([k, v]) => `${k} ${manShort(v)}`).join(' · ')}</p>
            {taxTxs.slice(0, taxOpen ? undefined : TAX_PREVIEW).map((t) => (
              <button key={t.id} className="press fixrow num" onClick={() => setEditTax(t)} aria-label={`${txName(t)} 종류 고치기`}>
                <span className="n">{txName(t)}<small>{shortDate(kstDate(t.occurredAt))} · {t.l2} · {t.source === 'sms' ? '문자 자동' : '직접 입력'}{t.cancel && ' · 취소'}</small></span>
                <span className="v">{won(signedAmount(t))}</span>
              </button>
            ))}
            <div className="taxfoot">
              <span className="txhint">항목 수정 가능</span>
              {taxTxs.length > TAX_PREVIEW && (
                <button className="linkbtn" onClick={() => setTaxOpen(!taxOpen)} aria-expanded={taxOpen}>
                  {taxOpen ? '접기' : `${taxTxs.length}건 모두 보기`}
                </button>
              )}
            </div>
          </>
        ) : <div className="empty"><div>{year}년에 낸 {TAX_LABEL}이 없어요.</div><small>시·구청 납부, 경찰청 범칙금 문자는 자동으로 기록돼요. 그 밖의 건 홈 '할 일'에서 입력해요.</small></div>}
      </Section>
      {editTax && <ReclassifySheet t={editTax} onClose={() => setEditTax(null)} />}
    </>
  );
}
