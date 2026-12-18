import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { manShort, signedMan } from '../domain/money';
import { parsePercentBp, parseWonInput, validateProfile, type LoanProfile, type Profile } from '../domain/profile';
import { useApp } from '../state/store';
import { Section, StatusText } from '../ui/kit';

/* ── 입력 초안(문자열) ↔ 프로필 ───────────────────────────── */

type LoanDraft = { id: string; name: string; owner: LoanProfile['owner']; balance: string; monthlyInterest: string; rate: string; interestSource: LoanProfile['interestSource'] };
type Draft = {
  retireMonth: string; resumeMonth: string; savingsTarget: string; actualMonthly: string;
  utility: string; living: string; child: string; supportAmount: string; supportStart: string;
  minusLimit: string; minusSign: 1 | -1; minusBalance: string; minusGoal: string; minusGoalDate: string; minusRate: string;
  loans: LoanDraft[];
  properties: { name: string; marketValue: string; deposit: string }[];
};

const str = (n: number | undefined) => (n === undefined ? '' : n.toLocaleString('ko-KR'));
const pct = (bp: number | undefined) => (bp === undefined ? '' : String(bp / 100));
let seq = 0;
const newLoan = (): LoanDraft => ({ id: `loan-${Date.now().toString(36)}-${seq++}`, name: '', owner: '본인', balance: '', monthlyInterest: '', rate: '', interestSource: 'manual' });

function draftOf(p: Profile | null, minusBalance: number, today: string): Draft {
  if (!p) {
    return {
      retireMonth: '', resumeMonth: today.slice(0, 7), savingsTarget: '', actualMonthly: '',
      utility: '', living: '', child: '', supportAmount: '', supportStart: '',
      minusLimit: '', minusSign: 1, minusBalance: '', minusGoal: '', minusGoalDate: '', minusRate: '',
      loans: [newLoan()], properties: [],
    };
  }
  return {
    retireMonth: p.retireMonth, resumeMonth: p.resumeMonth, savingsTarget: str(p.savingsTarget), actualMonthly: str(p.actualMonthly),
    utility: str(p.allocation.utility), living: str(p.allocation.living), child: str(p.allocation.child),
    supportAmount: str(p.childSupport?.amount), supportStart: p.childSupport?.startMonth ?? '',
    minusLimit: str(p.minus.limit), minusSign: minusBalance < 0 ? -1 : 1, minusBalance: str(Math.abs(minusBalance)),
    minusGoal: str(p.minus.goal), minusGoalDate: p.minus.goalDate, minusRate: pct(p.minus.rateBp),
    loans: p.loans.map((l) => ({ id: l.id, name: l.name, owner: l.owner, balance: str(l.balance), monthlyInterest: str(l.monthlyInterest), rate: pct(l.rateBp), interestSource: l.interestSource })),
    properties: p.properties.map((x) => ({ name: x.name, marketValue: str(x.marketValue), deposit: str(x.deposit) })),
  };
}

/** 필수 금액: 비었거나 잘못되면 NaN(검사에서 걸림). 선택 금액: 비었으면 0. */
const req = (v: string) => parseWonInput(v) ?? NaN;
const opt = (v: string) => (v.trim() === '' ? 0 : parseWonInput(v) ?? NaN);
const rate = (v: string) => { const r = parsePercentBp(v); return r === null ? NaN : r; };

function profileOf(d: Draft): Profile {
  const support = opt(d.supportAmount);
  return {
    mode: 'real', retireMonth: d.retireMonth, resumeMonth: d.resumeMonth, savingsTarget: req(d.savingsTarget), actualMonthly: req(d.actualMonthly),
    allocation: { utility: req(d.utility), living: req(d.living), child: opt(d.child) },
    childSupport: support > 0 || d.supportStart ? { amount: support, startMonth: d.supportStart } : undefined,
    minus: { limit: opt(d.minusLimit), goal: opt(d.minusGoal), goalDate: d.minusGoalDate, rateBp: rate(d.minusRate) },
    loans: d.loans.map((l) => ({ id: l.id, name: l.name.trim(), owner: l.owner, balance: req(l.balance), monthlyInterest: opt(l.monthlyInterest), interestSource: l.interestSource, rateBp: rate(l.rate) })),
    properties: d.properties.map((x) => ({ name: x.name.trim(), marketValue: req(x.marketValue), deposit: opt(x.deposit) })),
    openingDebt: 0,
  };
}

/* ── 입력 칸 ───────────────────────────── */

function Row({ label, sub, err, children }: { label: string; sub?: ReactNode; err?: string; children: ReactNode }) {
  return (
    <div>
      <label className="field num"><span className="n">{label}{sub && <small>{sub}</small>}</span>{children}</label>
      {err && <div className="field ferr"><StatusText status="alarm" text={err} /></div>}
    </div>
  );
}
function Money({ label, sub, value, onChange, err, optional }: { label: string; sub?: string; value: string; onChange: (v: string) => void; err?: string; optional?: boolean }) {
  const n = parseWonInput(value);
  const help = [sub, n ? manShort(n) : optional ? '없으면 비워 두세요' : undefined].filter(Boolean).join(' · ');
  return (
    <Row label={label} sub={help || undefined} err={err}>
      <input inputMode="numeric" value={value} placeholder="0" aria-label={label} aria-invalid={!!err}
        onChange={(e) => { const raw = e.target.value.replace(/[^\d]/g, ''); onChange(raw ? Number(raw).toLocaleString('ko-KR') : ''); }} />
    </Row>
  );
}
function Month({ label, sub, value, onChange, err }: { label: string; sub?: string; value: string; onChange: (v: string) => void; err?: string }) {
  return <Row label={label} sub={sub} err={err}><input type="month" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} aria-invalid={!!err} className="wide" /></Row>;
}

/* ── 단계 ───────────────────────────── */

const STEPS = [
  { title: '은퇴 목표', keys: ['retireMonth', 'resumeMonth', 'savingsTarget', 'actualMonthly'] },
  { title: '월급날 분배', keys: ['allocation.', 'childSupport.'] },
  { title: '마이너스통장', keys: ['minus.', 'minusBalance'] },
  { title: '대출', keys: ['loans.'] },
  { title: '부동산', keys: ['properties.'] },
  { title: '확인', keys: [] },
] as const;

const errorsFor = (step: number, all: Record<string, string>) =>
  Object.fromEntries(Object.entries(all).filter(([k]) => STEPS[step]!.keys.some((p) => (p.endsWith('.') ? k.startsWith(p) : k === p))));

/** 시작 화면: 처음 열었을 때(저장본 없음). */
export function Welcome({ onStart }: { onStart: () => void }) {
  const startDemo = useApp((s) => s.startDemo);
  return (
    <div className="welcome">
      <ShieldCheck className="i" aria-hidden />
      <h1 className="title">은퇴 준비 가계부</h1>
      <p>이번 달 생활비, 마이너스통장, 대출 상환을 한 화면에서 봐요.<br />입력한 정보는 <b>이 기기에만</b> 저장되고 밖으로 나가지 않아요.</p>
      <button className="btn" onClick={onStart}>내 정보로 시작</button>
      <button className="btn sub" onClick={startDemo}>데모 둘러보기</button>
      <small>데모는 가짜 데이터예요. 나중에 설정 탭에서 내 정보로 시작할 수 있어요.</small>
    </div>
  );
}

/** 첫 실행 설정(5단계 + 확인). edit이면 '내 정보 수정'(기록 유지). */
export function Setup({ edit, onDone }: { edit: boolean; onDone: () => void }) {
  const today = useApp((s) => s.today);
  const profile = useApp((s) => s.profile);
  const minusNow = useApp((s) => s.minusBalance);
  const startReal = useApp((s) => s.startReal);
  const updateProfile = useApp((s) => s.updateProfile);
  const [d, setD] = useState<Draft>(() => draftOf(edit ? profile : null, edit ? minusNow : 0, today));
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState<Record<string, string>>({});
  const set = <K extends keyof Draft>(k: K) => (v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setLoan = (i: number, patch: Partial<LoanDraft>) => setD((x) => ({ ...x, loans: x.loans.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const setProp = (i: number, patch: Partial<Draft['properties'][number]>) => setD((x) => ({ ...x, properties: x.properties.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));

  const built = useMemo(() => profileOf(d), [d]);
  const minusBalance = (parseWonInput(d.minusBalance || '0') ?? NaN) * d.minusSign;
  const allErrors = useMemo(() => {
    const e = validateProfile(built, today);
    if (!edit) {
      if (!Number.isInteger(minusBalance)) e.minusBalance = '금액을 넣어 주세요';
      else if (minusBalance < -built.minus.limit) e.minusBalance = '한도보다 더 빌릴 수 없어요';
    }
    return e;
  }, [built, today, edit, minusBalance]);
  const err = (k: string) => shown[k];

  const next = () => {
    const e = errorsFor(step, allErrors);
    setShown(e);
    if (Object.keys(e).length) return;
    window.scrollTo(0, 0);
    setStep(step + 1);
  };
  const onboarded = useApp((s) => s.onboarded);
  const back = () => {
    setShown({}); window.scrollTo(0, 0);
    if (step > 0) { setStep(step - 1); return; }
    location.hash = onboarded ? 'settings' : 'home';
    onDone();
  };
  const finish = () => {
    if (Object.keys(allErrors).length) {
      const first = STEPS.findIndex((_, i) => Object.keys(errorsFor(i, allErrors)).length > 0);
      setShown(errorsFor(first, allErrors)); setStep(first); return;
    }
    if (edit) updateProfile(built);
    else startReal(built, minusBalance);
    location.hash = edit ? 'settings' : 'home';
    onDone();
  };

  return (
    <div className="setup">
      <div className="stickytop">
        <header className="top"><h1 className="title">{edit ? '내 정보 수정' : '내 정보 설정'}</h1><span className="date num">{step + 1} / {STEPS.length} · {STEPS[step]!.title}</span></header>
        <div className="steps" aria-hidden>{STEPS.map((s, i) => <i key={s.title} className={i <= step ? 'on' : ''} />)}</div>
      </div>

      {step === 0 && (
        <Section title="은퇴 목표" aside="부채 0 + 저축 목표">
          <Month label="은퇴 월" value={d.retireMonth} onChange={set('retireMonth')} err={err('retireMonth')} />
          <Month label="상환 재개 월" sub="목돈 준비가 끝나고 갚기 시작하는 달" value={d.resumeMonth} onChange={set('resumeMonth')} err={err('resumeMonth')} />
          <Money label="은퇴 때 저축 목표" sub="마이너스통장 플러스 잔액" value={d.savingsTarget} onChange={set('savingsTarget')} err={err('savingsTarget')} />
          <Money label="매달 갚거나 모을 수 있는 돈" sub="지금 속도(예상)" value={d.actualMonthly} onChange={set('actualMonthly')} err={err('actualMonthly')} />
        </Section>
      )}

      {step === 1 && (
        <>
          <Section title="월급날(21일) 분배" aside="이체하는 금액">
            <Money label="공과금통장" value={d.utility} onChange={set('utility')} err={err('allocation.utility')} />
            <Money label="생활비통장" sub="변동비 상한 합계와 비교" value={d.living} onChange={set('living')} err={err('allocation.living')} />
            <Money label="아이 용돈" value={d.child} onChange={set('child')} err={err('allocation.child')} optional />
          </Section>
          <Section title="아이 생활비 지원" aside="선택">
            <Money label="매달 금액" value={d.supportAmount} onChange={set('supportAmount')} err={err('childSupport.amount')} optional />
            <Month label="시작 월" value={d.supportStart} onChange={set('supportStart')} err={err('childSupport.startMonth')} />
          </Section>
        </>
      )}

      {step === 2 && (
        <Section title="마이너스통장" aside="없으면 0">
          <Money label="한도" value={d.minusLimit} onChange={set('minusLimit')} err={err('minus.limit')} optional />
          {!edit && (
            <>
              <div className="seg" role="group" aria-label="잔액 부호" style={{ margin: '12px 16px 4px' }}>
                <button aria-pressed={d.minusSign === 1} onClick={() => set('minusSign')(1)}>+ 플러스 잔액</button>
                <button aria-pressed={d.minusSign === -1} onClick={() => set('minusSign')(-1)}>− 빌려 쓰는 중</button>
              </div>
              <Money label="현재 잔액" sub={d.minusSign < 0 ? '마이너스면 대출로 계산' : '플러스면 저축으로 계산'} value={d.minusBalance} onChange={set('minusBalance')} err={err('minusBalance')} optional />
            </>
          )}
          <Money label="목표 잔액" sub="목돈 모으기 목표" value={d.minusGoal} onChange={set('minusGoal')} err={err('minus.goal')} optional />
          <Row label="목표 기한" err={err('minus.goalDate')}>
            <input type="date" value={d.minusGoalDate} onChange={(e) => set('minusGoalDate')(e.target.value)} aria-label="목표 기한" className="wide" />
          </Row>
          <Row label="금리(%)" sub="모르면 비워 두세요" err={err('minus.rateBp')}>
            <input inputMode="decimal" value={d.minusRate} onChange={(e) => set('minusRate')(e.target.value)} placeholder="예: 5.5" aria-label="마이너스통장 금리" />
          </Row>
        </Section>
      )}

      {step === 3 && (
        <>
          {d.loans.map((l, i) => (
            <Section key={l.id} title={`대출 ${i + 1}`} aside={<button className="linkbtn" onClick={() => setD((x) => ({ ...x, loans: x.loans.filter((_, j) => j !== i) }))} aria-label={`대출 ${i + 1} 삭제`}><Trash2 className="i" /> 삭제</button>}>
              <Row label="이름" sub="예: A은행 신용대출" err={err(`loans.${i}.name`)}>
                <input value={l.name} onChange={(e) => setLoan(i, { name: e.target.value })} aria-label={`대출 ${i + 1} 이름`} className="wide" />
              </Row>
              <div className="seg" role="group" aria-label="누구 대출" style={{ margin: '12px 16px 4px' }}>
                {(['본인', '배우자'] as const).map((o) => <button key={o} aria-pressed={l.owner === o} onClick={() => setLoan(i, { owner: o })}>{o}</button>)}
              </div>
              <Money label="현재 잔액" value={l.balance} onChange={(v) => setLoan(i, { balance: v })} err={err(`loans.${i}.balance`)} />
              <Money label="월 이자" value={l.monthlyInterest} onChange={(v) => setLoan(i, { monthlyInterest: v })} err={err(`loans.${i}.monthlyInterest`)} optional />
              <Row label="금리(%)" sub="모르면 비우면 월 이자로 추정" err={err(`loans.${i}.rateBp`)}>
                <input inputMode="decimal" value={l.rate} onChange={(e) => setLoan(i, { rate: e.target.value })} placeholder="예: 4.5" aria-label={`대출 ${i + 1} 금리`} />
              </Row>
              <div className="field"><span className="n">이자 납부<small>{l.interestSource === 'sms' ? '공과금통장 출금 문자로 자동 기록' : '홈 할 일에서 매달 입력'}</small></span></div>
              <div className="seg" role="group" aria-label="이자 납부 방법" style={{ margin: '0 16px 12px' }}>
                <button aria-pressed={l.interestSource === 'manual'} onClick={() => setLoan(i, { interestSource: 'manual' })}>직접 입력</button>
                <button aria-pressed={l.interestSource === 'sms'} onClick={() => setLoan(i, { interestSource: 'sms' })}>문자 자동</button>
              </div>
            </Section>
          ))}
          {d.loans.length === 0 && <div className="sec"><div className="panel empty">대출이 없으면 그대로 다음으로 가세요.</div></div>}
          <div className="row2 pad"><button className="btn sub" onClick={() => setD((x) => ({ ...x, loans: [...x.loans, newLoan()] }))}><Plus className="i" aria-hidden /> 대출 추가</button></div>
        </>
      )}

      {step === 4 && (
        <>
          {d.properties.map((x, i) => (
            <Section key={i} title={`부동산 ${i + 1}`} aside={<button className="linkbtn" onClick={() => setD((y) => ({ ...y, properties: y.properties.filter((_, j) => j !== i) }))} aria-label={`부동산 ${i + 1} 삭제`}><Trash2 className="i" /> 삭제</button>}>
              <Row label="이름" err={err(`properties.${i}.name`)}>
                <input value={x.name} onChange={(e) => setProp(i, { name: e.target.value })} aria-label={`부동산 ${i + 1} 이름`} className="wide" />
              </Row>
              <Money label="매매가(시세)" value={x.marketValue} onChange={(v) => setProp(i, { marketValue: v })} err={err(`properties.${i}.marketValue`)} />
              <Money label="받은 보증금" sub="돌려줄 돈 = 부채" value={x.deposit} onChange={(v) => setProp(i, { deposit: v })} err={err(`properties.${i}.deposit`)} optional />
            </Section>
          ))}
          {d.properties.length === 0 && <div className="sec"><div className="panel empty">순자산 계산에 쓰여요. 없으면 그대로 다음으로 가세요.</div></div>}
          <div className="row2 pad"><button className="btn sub" onClick={() => setD((y) => ({ ...y, properties: [...y.properties, { name: '', marketValue: '', deposit: '' }] }))}><Plus className="i" aria-hidden /> 부동산 추가</button></div>
        </>
      )}

      {step === 5 && (
        <>
          <Section title="확인">
            <div className="loan num"><span className="n">은퇴</span><span className="v">{built.retireMonth.slice(0, 4)}년 {Number(built.retireMonth.slice(5))}월</span><span className="s">상환 재개 {built.resumeMonth.replace('-', '.')} · 저축 목표 {manShort(built.savingsTarget)}</span><span /></div>
            <div className="loan num"><span className="n">월급날 분배</span><span className="v">{manShort(built.allocation.utility + built.allocation.living + built.allocation.child)}</span><span className="s">공과금 {manShort(built.allocation.utility)} · 생활비 {manShort(built.allocation.living)} · 용돈 {manShort(built.allocation.child)}</span><span /></div>
            <div className="loan num"><span className="n">마이너스통장</span><span className="v">{edit ? signedMan(minusNow) : signedMan(minusBalance)}</span><span className="s">한도 {manShort(built.minus.limit)} · 목표 {manShort(built.minus.goal)}{built.minus.goalDate ? ` (${built.minus.goalDate.slice(2).replace(/-/g, '.')})` : ''}</span><span /></div>
            <div className="loan num"><span className="n">대출 {built.loans.length}건</span><span className="v">{manShort(built.loans.reduce((s, l) => s + l.balance, 0))}</span><span className="s">{built.loans.map((l) => l.name).join(' · ') || '없음'}</span><span /></div>
            <div className="loan num"><span className="n">부동산 {built.properties.length}건</span><span className="v">{manShort(built.properties.reduce((s, x) => s + x.marketValue, 0))}</span><span className="s">보증금 {manShort(built.properties.reduce((s, x) => s + x.deposit, 0))}</span><span /></div>
          </Section>
          <p className="note">{edit
            ? '지금까지의 기록(거래·상환·상한)은 그대로 두고 내 정보만 바꿔요.'
            : '시작하면 데모 데이터는 모두 지우고 빈 가계부로 시작해요. 항목별 상한은 설정 탭에서 조정하세요. 입력한 값은 이 기기에만 저장돼요.'}</p>
        </>
      )}

      <div className="savebar wizard">
        <div className="in">
          <button className="btn sub" onClick={back}>{step === 0 ? '닫기' : '이전'}</button>
          <span />
          {step < STEPS.length - 1
            ? <button className="btn" onClick={next}>다음</button>
            : <button className="btn" onClick={finish}>{edit ? '저장' : '시작하기'}</button>}
        </div>
      </div>
    </div>
  );
}
