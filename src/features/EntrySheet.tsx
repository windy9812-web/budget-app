import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { won } from '../domain/money';
import { budgetMonthOf } from '../domain/period';
import { TAX_TYPES } from '../data/demo';
import { TAX_LABEL } from '../domain/classify/tax-rules';
import { matchLoanByBalance, parseLoanNotice } from '../domain/sms/loan-notice';
import { loanBalanceOf } from '../domain/profile';
import { useApp } from '../state/store';
import { monthTodo } from '../state/todo';

export type EntryType = 'salary' | 'bonus' | 'interest' | 'tax';
const TITLE: Record<EntryType, string> = { salary: '급여 입력', bonus: '상여금 입력', interest: '대출 이자 입력', tax: `${TAX_LABEL} 입력` };
const toNum = (v: string) => Number(v.replace(/[^\d]/g, ''));

function Money({ label, sub, value, onChange }: { label: string; sub?: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field num">
      <span className="n">{label}{sub && <small>{sub}</small>}</span>
      <input inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" aria-label={label} />
    </label>
  );
}

/** 홈 '할 일'에서 여는 입력 시트. 지난달 금액을 미리 채운다. */
export function EntrySheet({ type, onClose }: { type: EntryType; onClose: () => void }) {
  const today = useApp((s) => s.today);
  const txs = useApp((s) => s.txs);
  const addEntry = useApp((s) => s.addEntry);
  const loans = useApp((s) => s.profile.loans);
  const MANUAL_LOANS = useMemo(() => loans.filter((l) => l.interestSource === 'manual'), [loans]);
  const period = budgetMonthOf(today);
  const todo = useMemo(() => monthTodo(txs, period, MANUAL_LOANS.map((l) => l.id)), [txs, period, MANUAL_LOANS]);

  const [date, setDate] = useState(type === 'salary' ? period.start : today);
  const [me, setMe] = useState(todo.salary.me.done ? '' : String(todo.salary.me.last || ''));
  const [spouse, setSpouse] = useState(todo.salary.spouse.done ? '' : String(todo.salary.spouse.last || ''));
  const [amount, setAmount] = useState('');
  const [who, setWho] = useState('나');
  const [taxType, setTaxType] = useState<string>(TAX_TYPES[0]);
  const [memo, setMemo] = useState('');
  const [interest, setInterest] = useState<Record<string, string>>(
    Object.fromEntries(MANUAL_LOANS.map((l) => [l.id, String(l.monthlyInterest)])),
  );

  // 알림톡 붙여넣기(대출 이자): 잔액으로 대출을 찾아 이자·납입일을 채운다
  const profile = useApp((s) => s.profile);
  const repayments = useApp((s) => s.repayments);
  const [paste, setPaste] = useState<string | null>(null);
  const [pasteMsg, setPasteMsg] = useState('');
  const [loanDate, setLoanDate] = useState<Record<string, string>>({});
  const readNotice = () => {
    const n = parseLoanNotice(paste ?? '');
    if (!n) { setPasteMsg('이자 금액을 찾지 못했어요. 알림톡 글 전체를 붙여넣어 주세요.'); return; }
    const loan = matchLoanByBalance(MANUAL_LOANS, (l) => loanBalanceOf(profile, l.id, repayments), n.balance)
      ?? (MANUAL_LOANS.length === 1 ? MANUAL_LOANS[0] : undefined);
    if (!loan) { setPasteMsg(`이자 ${won(n.interest)}을 읽었지만 어느 대출인지 몰라요(잔액 ${n.balance ? won(n.balance) : '없음'}). 아래 칸에 직접 넣어 주세요.`); return; }
    setInterest((x) => ({ ...x, [loan.id]: String(n.interest) }));
    if (n.dueDate) setLoanDate((x) => ({ ...x, [loan.id]: n.dueDate! }));
    setPasteMsg(`${loan.name} 이자 ${won(n.interest)}${n.dueDate ? ` · ${Number(n.dueDate.slice(5, 7))}/${Number(n.dueDate.slice(8))} 납입` : ''}으로 채웠어요. 확인 후 저장하세요.`);
    setPaste(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = () => {
    if (type === 'salary') {
      if (!todo.salary.me.done && toNum(me)) addEntry({ type: 'salary', who: 'me', amount: toNum(me), date });
      if (!todo.salary.spouse.done && toNum(spouse)) addEntry({ type: 'salary', who: 'spouse', amount: toNum(spouse), date });
    } else if (type === 'bonus') {
      addEntry({ type: 'bonus', amount: toNum(amount), date, memo: who });
    } else if (type === 'interest') {
      for (const l of MANUAL_LOANS) if (toNum(interest[l.id] ?? '')) addEntry({ type: 'interest', loanId: l.id, amount: toNum(interest[l.id]!), date: loanDate[l.id] ?? date });
    } else {
      addEntry({ type: 'tax', l2: taxType, amount: toNum(amount), date, memo: memo || undefined });
    }
    onClose();
  };
  const canSave = type === 'salary' ? toNum(me) > 0 || toNum(spouse) > 0
    : type === 'interest' ? MANUAL_LOANS.some((l) => toNum(interest[l.id] ?? '') > 0)
    : toNum(amount) > 0;

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={TITLE[type]} onClick={(e) => e.stopPropagation()}>
        <div className="sh"><h3>{TITLE[type]}</h3><button className="iconbtn" onClick={onClose} aria-label="닫기"><X className="i" /></button></div>
        <p className="hint">
          {type === 'salary' && '월급은 문자가 오지 않아서 직접 입력해요. 지난달 금액을 미리 채워 두었어요.'}
          {type === 'bonus' && '성과급·상여금은 들어온 날 입력하면 분석 탭의 수입 추이에 반영돼요.'}
          {type === 'interest' && '문자로 오지 않는 대출 이자예요. 같은 달에 다시 입력하면 바뀌어요.'}
          {type === 'tax' && '시·구청 납부·경찰청 범칙금처럼 문자로 온 건 자동으로 기록돼요. 문자가 없는 것만 입력하세요(예산 탭 세금&범칙금에 함께 보여요).'}
        </p>
        {type === 'salary' && (
          <>
            {todo.salary.me.done
              ? <div className="field"><span className="n">나<small>입력됨 {won(todo.salary.me.amount)}</small></span></div>
              : <Money label="나" sub={todo.salary.me.last ? `지난달 ${won(todo.salary.me.last)}` : undefined} value={me} onChange={setMe} />}
            {todo.salary.spouse.done
              ? <div className="field"><span className="n">배우자<small>입력됨 {won(todo.salary.spouse.amount)}</small></span></div>
              : <Money label="배우자" sub={todo.salary.spouse.last ? `지난달 ${won(todo.salary.spouse.last)}` : undefined} value={spouse} onChange={setSpouse} />}
          </>
        )}
        {type === 'bonus' && (
          <>
            <label className="field"><span className="n">받은 사람</span>
              <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="받은 사람"><option>나</option><option>배우자</option></select></label>
            <Money label="금액" value={amount} onChange={setAmount} />
          </>
        )}
        {type === 'interest' && (
          <div className="paste">
            {paste === null
              ? <button className="btn sub" onClick={() => { setPaste(''); setPasteMsg(''); }}>은행 알림톡 붙여넣기</button>
              : (
                <>
                  <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} aria-label="알림톡 글"
                    placeholder="카카오톡의 '대출 이자(원리금) 납부 안내'를 길게 눌러 복사한 뒤 여기에 붙여넣으세요" />
                  <div className="row2"><button className="btn sub" onClick={() => setPaste(null)}>닫기</button><button className="btn" disabled={!paste.trim()} onClick={readNotice}>읽기</button></div>
                </>
              )}
            {pasteMsg && <p className="pmsg" role="status">{pasteMsg}</p>}
          </div>
        )}
        {type === 'interest' && MANUAL_LOANS.map((l) => (
          <Money key={l.id} label={l.name} sub={`${l.owner}${loanDate[l.id] ? ` · ${Number(loanDate[l.id]!.slice(5, 7))}/${Number(loanDate[l.id]!.slice(8))} 납입` : ''}${todo.interest.done.includes(l.id) ? ' · 이번 달 입력됨(다시 입력하면 바뀜)' : ` · 지난달 ${won(l.monthlyInterest)}`}`}
            value={interest[l.id] ?? ''} onChange={(v) => setInterest({ ...interest, [l.id]: v })} />
        ))}
        {type === 'tax' && (
          <>
            <label className="field"><span className="n">종류</span>
              <select value={taxType} onChange={(e) => setTaxType(e.target.value)} aria-label="세금 종류">{TAX_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
            <Money label="금액" value={amount} onChange={setAmount} />
            <label className="field"><span className="n">메모</span>
              <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 1기분" aria-label="메모" style={{ width: 160, textAlign: 'left', fontWeight: 500 }} /></label>
          </>
        )}
        <label className="field"><span className="n">날짜</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="날짜" /></label>
        <div className="row2"><button className="btn sub" onClick={onClose}>취소</button><button className="btn" disabled={!canSave} onClick={save}>저장</button></div>
      </div>
    </div>
  );
}
