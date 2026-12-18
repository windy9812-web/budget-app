import { useState } from 'react';
import { manShort, won } from '../domain/money';
import { demoAssets } from '../data/demo';
import { Bar, Section, StatusText } from '../ui/kit';
import { useAssets } from './useAssets';

const pctText = (bp: number) => `${(bp / 100).toFixed(2)}%`;

export function Goals() {
  const a = useAssets();
  const m = demoAssets.minus;
  const [form, setForm] = useState(false);
  const [loanId, setLoanId] = useState(a.priority[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const loanName = (id: string) => demoAssets.loans.find((l) => l.id === id)!;

  return (
    <>
      <div className="stickytop">
      <header className="top"><h1 className="title">목표·대출</h1><span className="date num">부채 {manShort(a.debt.total)}</span></header>

      <section className="verdict num">
        <div className="q">마이너스통장 목표 ({m.goalDate.slice(5).replace('-', '/')}까지)</div>
        <div className="a">{manShort(a.minus.toGoal)} 남았어요<br /><small>하루 {manShort(a.minus.dailyNeeded)}씩 · {a.minus.daysLeft}일</small></div>
        <div className="vbar" role="meter" aria-valuenow={a.minus.pct} aria-label="마이너스통장 목표 진행률"><i style={{ width: `${a.minus.pct}%` }} /></div>
        <div className="vrow"><span><b>+{manShort(m.balance)}</b> / {manShort(m.goal)}</span><span>쓸 수 있는 돈 <b>{manShort(a.minus.usable)}</b></span></div>
        <div className="evid">
          <div className="row">다음 입금 · {m.nextInflow.label}<span className="r">{m.nextInflow.date.slice(5).replace('-', '/')}</span></div>
        </div>
      </section>
      </div>

      <Section title="대출" aside="금리 높은 순">
        {a.priority.map((p, i) => {
          const l = loanName(p.id);
          return (
            <div className="loan num" key={p.id}>
              <span className="n">{l.name}{i === 0 && <span className="tag">우선 상환</span>}</span>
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
              <button className="btn sub" onClick={() => setForm(false)}>취소</button>
              <button className="btn" disabled={!Number(amount.replace(/\D/g, ''))}
                onClick={() => { setDone(`${loanName(loanId).name}에 ${won(Number(amount.replace(/\D/g, '')))} 상환 (데모라 저장되지 않아요)`); setForm(false); setAmount(''); }}>저장</button>
            </div>
          </div>
        )}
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
          <span className="s">대출 −{manShort(demoAssets.loans.reduce((s, l) => s + l.balance, 0))} · 마통 +{manShort(m.balance)}</span><span />
        </div>
      </Section>
    </>
  );
}
