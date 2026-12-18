import { useState } from 'react';
import { manShort, signedMan, won } from '../domain/money';
import { useApp } from '../state/store';
import { demoAssets } from '../data/demo';
import { Bar, Section, StatusText } from '../ui/kit';
import { useAssets } from './useAssets';
import { PlanSections, ymLabel } from './Plan';

const pctText = (bp: number) => `${(bp / 100).toFixed(2)}%`;

export function Goals() {
  const a = useAssets();
  const m = demoAssets.minus;
  const [form, setForm] = useState(false);
  const [loanId, setLoanId] = useState(a.priority[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [rError, setRError] = useState<string | null>(null);
  const addRepayment = useApp((s) => s.addRepayment);
  const saveRepayment = () => {
    const id = a.priority.some((x) => x.id === loanId) ? loanId : a.priority[0]?.id ?? '';
    const amt = Number(amount.replace(/\D/g, ''));
    try {
      addRepayment({ loanId: id, amount: amt, date: today });
      setDone(`${loanName(id).name}에 ${won(amt)} 상환 · 이 기기에 저장됨`); setForm(false); setAmount(''); setRError(null);
    } catch (e) { setRError(e instanceof Error ? e.message : '저장하지 못했어요'); }
  };
  const loanName = (id: string) => demoAssets.loans.find((l) => l.id === id)!;
  const p = a.pace;
  const balance = useApp((s) => s.minusBalance);
  const minusHistory = useApp((s) => s.minusHistory);
  const setMinusBalance = useApp((s) => s.setMinusBalance);
  const today = useApp((s) => s.today);
  const [mForm, setMForm] = useState(false);
  const [mSign, setMSign] = useState<1 | -1>(1);
  const [mAmount, setMAmount] = useState('');
  const [mDate, setMDate] = useState(today);
  const [mError, setMError] = useState<string | null>(null);
  const openMinus = () => { setMSign(balance < 0 ? -1 : 1); setMAmount(String(Math.abs(balance))); setMDate(today); setMError(null); setMForm(true); };
  const saveMinus = () => {
    try { setMinusBalance(mSign * Number(mAmount.replace(/\D/g, '')), mDate); setMForm(false); }
    catch (e) { setMError((e as Error).message); }
  };
  const gap = Math.max(0, p.requiredMonthly - demoAssets.actualMonthly);

  return (
    <>
      <div className="stickytop">
      <header className="top"><h1 className="title">목표</h1><span className="date num">{ymLabel(demoAssets.retireMonth)} 은퇴 · D-{a.retireDays.toLocaleString('ko-KR')}</span></header>
      <section className="verdict num">
        <div className="q">은퇴 목표 페이스 (부채 0 + 저축 {manShort(demoAssets.savingsTarget)})</div>
        <div className="a">필요한 속도의 <em>{p.ratioPct}%</em><br /><small>매달 {manShort(gap)} 더 필요해요</small></div>
        <div className="vbar" role="meter" aria-valuenow={p.ratioPct} aria-label="필요 페이스 대비"><i style={{ width: `${Math.min(100, p.ratioPct)}%` }} /><span className="tick" style={{ left: '80%' }} /></div>
        <div className="vrow"><span>필요 <b>{manShort(p.requiredMonthly)}</b>/월</span><span>예상 <b>{manShort(demoAssets.actualMonthly)}</b>/월</span></div>
        <div className="evid">
          <div className="row"><StatusText status={p.status} text={p.status === 'info' ? `${ymLabel(demoAssets.resumeMonth)} 상환 재개 전 · 목돈 준비 중` : undefined} /></div>
          <div className="row">마이너스통장 목표까지<span className="r">{manShort(a.minus.toGoal)} · {a.minus.daysLeft}일</span></div>
        </div>
      </section>
      </div>

      <Section title="마이너스통장" aside={minusHistory[0] ? `${minusHistory[0].date.slice(5).replace('-', '/')} 입력` : `${m.goalDate.slice(5).replace('-', '/')}까지 목표`}>
        <div className="gauge">
          <div className="g1"><span className="n">{balance >= 0 ? '모으는 중' : '빌려 쓰는 중'}</span>
            <StatusText status={balance >= 0 ? 'info' : 'warn'} text={balance >= 0 ? `${a.minus.pct}% · 저축` : '대출에 포함'} />
            <span className="v">{signedMan(balance)}<small>/ {manShort(m.goal)}</small></span></div>
          <Bar pct={a.minus.pct} status="info" label="마이너스통장 목표 진행률" />
          <div className="g2"><span>남은 {manShort(a.minus.toGoal)} · 하루 {manShort(a.minus.dailyNeeded)}</span><span>쓸 수 있는 돈 {manShort(a.minus.usable)}</span></div>
        </div>
        {mForm ? (
          <div>
            <div className="seg" role="group" aria-label="잔액 부호" style={{ margin: '12px 16px 4px' }}>
              <button aria-pressed={mSign === 1} onClick={() => setMSign(1)}>+ 플러스 잔액</button>
              <button aria-pressed={mSign === -1} onClick={() => setMSign(-1)}>− 빌려 쓰는 중</button>
            </div>
            <label className="field num"><span className="n">현재 잔액<small>한도 {manShort(m.limit)}까지 마이너스 가능</small></span>
              <input inputMode="numeric" value={mAmount} onChange={(e) => setMAmount(e.target.value)} aria-label="마이너스통장 현재 잔액" /></label>
            <label className="field"><span className="n">기준일</span>
              <input type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} aria-label="기준일"
                style={{ font: 'inherit', padding: 8, borderRadius: 8, border: '1px solid var(--line-2)', background: 'var(--surface)' }} /></label>
            {mError && <div className="field"><StatusText status="alarm" text={mError} /></div>}
            <div className="row2"><button className="btn sub" onClick={() => setMForm(false)}>취소</button>
              <button className="btn" disabled={mAmount.replace(/\D/g, '') === ''} onClick={saveMinus}>저장</button></div>
          </div>
        ) : (
          <div className="row2"><button className="btn" onClick={openMinus}>현재 잔액 입력</button></div>
        )}
      </Section>

      <PlanSections />

      <Section title="대출" aside="금리 높은 순">
        {a.debtItems.map((p, i) => {
          const tag = i === 0 && <span className="tag">우선 상환</span>;
          if (p.kind === 'minus') {
            return (
              <div className="loan num" key={p.id} data-testid="debt-minus">
                <span className="n">마이너스통장{tag}</span>
                <span className="v">{manShort(p.balance)}</span>
                <span className="s">빌려 쓰는 중 · 잔액이 플러스가 되면 저축으로 바뀜</span>
                <span className="s r">{p.rateBp < 0 ? '금리 미입력' : pctText(p.rateBp)}</span>
              </div>
            );
          }
          const l = loanName(p.id);
          return (
            <div className="loan num" key={p.id}>
              <span className="n">{l.name}{tag}</span>
              <span className="v">{manShort(p.balance)}</span>
              <span className="s">{l.owner} · 이자 {l.interestSource === 'sms' ? '문자 자동' : '직접 입력'} · 월 {manShort(l.monthlyInterest)}</span>
              <span className="s r">{p.estimated ? '추정 ' : ''}{pctText(p.rateBp)}</span>
            </div>
          );
        })}
        <div className="gauge">
          <div className="g1"><span className="n">전체 상환률</span><span className="v">{a.debt.pct}<small>%</small></span></div>
          <Bar pct={a.debt.pct} status="ok" label="전체 상환률" />
          <div className="g2"><span>{manShort(a.debt.repaid)} 갚음</span><span>남은 {manShort(a.debt.total)}</span></div>
        </div>
        {!form ? (
          <div className="row2"><button className="btn" onClick={() => { setForm(true); setDone(null); }}>상환 입력</button></div>
        ) : (
          <div>
            <div className="field num">
              <span className="n">대출</span>
              <select value={loanId} onChange={(e) => setLoanId(e.target.value)} aria-label="상환할 대출"
                style={{ font: 'inherit', padding: '8px', borderRadius: 8, border: '1px solid var(--line-2)', background: 'var(--surface)' }}>
                {a.priority.map((p) => <option key={p.id} value={p.id}>{loanName(p.id).name} ({loanName(p.id).owner})</option>)}
              </select>
            </div>
            <div className="field num">
              <span className="n">상환 금액</span>
              <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" aria-label="상환 금액" />
            </div>
            <div className="row2">
              <button className="btn sub" onClick={() => { setForm(false); setRError(null); }}>취소</button>
              <button className="btn" disabled={!Number(amount.replace(/\D/g, ''))} onClick={saveRepayment}>저장</button>
            </div>
          </div>
        )}
        {rError && <div className="field"><StatusText status="alarm" text={rError} /></div>}
        {done && <div className="field"><StatusText status="ok" text={done} /></div>}
      </Section>

      <Section title="순자산" aside="매매가 − 보증금 − 대출 ± 마통">
        {demoAssets.properties.map((p) => (
          <div className="loan num" key={p.name}>
            <span className="n">{p.name}</span><span className="v">{manShort(p.marketValue)}</span>
            <span className="s">보증금 {manShort(p.deposit)}</span><span className="s r">순 {manShort(p.marketValue - p.deposit)}</span>
          </div>
        ))}
        <div className="loan num">
          <span className="n">합계</span><span className="v">{manShort(a.netWorth)}</span>
          <span className="s">대출 −{manShort(demoAssets.loans.reduce((s, l) => s + l.balance, 0))} · 마통 {signedMan(balance)}</span><span />
        </div>
      </Section>
    </>
  );
}
