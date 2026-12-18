import { CircleCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { won } from '../domain/money';
import type { Category } from '../domain/sms/types';
import { kstDate, kstParts } from '../domain/time';
import { demoAssets, type AppTx } from '../data/demo';
import { useApp } from '../state/store';
import { Section, shortDate } from '../ui/kit';

const VARIABLE = ['마트', '카페&외식', '배달', '쇼핑', '편의점', '주유', '교통', '의료', '문화'];

/** 추천 1개 + 후보 3개: 이번 달 자주 쓴 변동비 항목 순. 은행 출금은 아이·공과금 후보. */
function candidates(t: AppTx, freq: string[]): Category[] {
  if (t.issuer === 'woori-bank') {
    const child: Category = { l1: '아이생활비', l2: '용돈' };
    const utility: Category = { l1: '고정비', l2: '공과금', l3: '기타' };
    return t.l1 === '아이생활비' ? [child, utility] : [utility, child];
  }
  const order = [...freq, ...VARIABLE.filter((x) => !freq.includes(x))];
  return order.slice(0, 4).map((l2) => ({ l1: '변동비', l2, l3: '기타' }));
}

function ReviewCard({ t, freq }: { t: AppTx; freq: string[] }) {
  const classify = useApp((s) => s.classify);
  const ignore = useApp((s) => s.ignore);
  const [raw, setRaw] = useState(false);
  const [more, setMore] = useState(false);
  const c = candidates(t, freq);
  const p = kstParts(t.occurredAt);
  const name = t.merchant ?? t.counterparty ?? '알 수 없는 문자';
  const shown = more ? [...c, ...VARIABLE.filter((x) => !c.some((k) => k.l2 === x)).map((l2) => ({ l1: '변동비' as const, l2, l3: '기타' }))] : c;
  return (
    <div className="card num">
      <div className="h"><span className="m">{name}</span><span className="amt">{won(t.amount)}</span></div>
      <div className="meta">
        {shortDate(kstDate(t.occurredAt))} {String(p.hh).padStart(2, '0')}:{String(p.mm).padStart(2, '0')} ·{' '}
        {t.issuer === 'woori-bank' ? '우리은행 출금' : t.issuer === 'samsung-card' ? '삼성카드' : '우리카드'} ·{' '}
        <button className="linkbtn" onClick={() => setRaw(!raw)} aria-expanded={raw}>{raw ? '원문 닫기' : '문자 원문'}</button>
      </div>
      {raw && <div className="raw">{t.raw.replace('[Web발신]\n', '')}</div>}
      <div className="chips" role="group" aria-label={`${name} 분류`}>
        {shown.map((k, i) => (
          <button key={`${k.l1}/${k.l2}`} className={`chip${i === 0 ? ' rec' : ''}`} onClick={() => classify(t.id, k)}
            aria-label={`${k.l2}${i === 0 ? ' (추천)' : ''}로 분류`}>
            {k.l1 === '변동비' ? k.l2 : `${k.l1}·${k.l2}`}
          </button>
        ))}
        {!more && t.issuer !== 'woori-bank' && <button className="chip ghost" onClick={() => setMore(true)}>더보기</button>}
        <button className="chip ghost" onClick={() => classify(t.id, { l1: '변동비', l2: '기타' })}>기타</button>
        <button className="chip ghost" onClick={() => ignore(t.id)}>무시</button>
      </div>
    </div>
  );
}

function InterestRow({ loan }: { loan: (typeof demoAssets.loans)[number] }) {
  const [value, setValue] = useState(String(loan.monthlyInterest));
  const [saved, setSaved] = useState(false);
  const n = Number(value.replace(/[^\d]/g, ''));
  return (
    <div className="field num">
      <span className="n">{loan.name}<small>{loan.owner} · 지난달 {won(loan.monthlyInterest)}</small></span>
      {saved ? (
        <span className="st ok"><CircleCheck className="i" aria-hidden />입력됨</span>
      ) : (
        <>
          <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`${loan.name} 이번 달 이자`} />
          <button className="btn" disabled={!n} onClick={() => setSaved(true)}>저장</button>
        </>
      )}
    </div>
  );
}

export function Inbox() {
  const txs = useApp((s) => s.txs);
  const learned = useApp((s) => s.learned);
  const pending = txs.filter((t) => t.status === 'needs_review');
  const freq = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of txs) if (t.status === 'confirmed' && t.l1 === '변동비' && t.l2 && t.l2 !== '기타') m.set(t.l2, (m.get(t.l2) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }, [txs]);

  return (
    <>
      <header className="top"><h1 className="title">분류</h1><span className="date num">대기 {pending.length}건</span></header>
      <p className="demo-note">한 번 고르면 같은 가맹점은 다음부터 자동으로 분류돼요.{learned.length > 0 && ` 학습한 규칙 ${learned.length}개.`}</p>
      <Section title="분류 대기" aside="강조된 칩이 추천">
        {pending.length ? pending.map((t) => <ReviewCard key={t.id} t={t} freq={freq} />) : (
          <div className="empty"><CircleCheck className="i" aria-hidden /><div>모두 분류했어요.</div><small>새 문자가 오면 여기에 모여요.</small></div>
        )}
      </Section>
      <Section title="이번 달 이자 입력" aside="문자로 안 오는 대출">
        {demoAssets.loans.filter((l) => l.interestSource === 'manual').map((l) => <InterestRow key={l.id} loan={l} />)}
      </Section>
    </>
  );
}
