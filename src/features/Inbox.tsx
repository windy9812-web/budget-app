import { CircleCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { won } from '../domain/money';
import { signedAmount, spendSign } from '../domain/summary';
import type { Category } from '../domain/sms/types';
import { kstDate, kstParts } from '../domain/time';
import type { AppTx } from '../data/demo';
import { useApp } from '../state/store';
import { Section, shortDate } from '../ui/kit';
import { normalizeMerchant } from '../domain/classify/merchant-rules';
import { ReclassifySheet, txCategory, txName } from './ReclassifySheet';

const VARIABLE = ['마트', '카페&외식', '배달', '쇼핑', '편의점', '차량', '교통', '의료', '문화'];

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
      <div className="h"><span className="m">{name}</span><span className="amt">{won(signedAmount(t))}</span></div>
      <div className="meta">
        {shortDate(kstDate(t.occurredAt))} {String(p.hh).padStart(2, '0')}:{String(p.mm).padStart(2, '0')} ·{' '}
        {t.issuer === 'woori-bank' ? '우리은행 출금' : t.issuer === 'samsung-card' ? '삼성카드' : '우리카드'}{t.cancel && ' 취소'} ·{' '}
        <button className="linkbtn" onClick={() => setRaw(!raw)} aria-expanded={raw}>{raw ? '원문 닫기' : '문자 원문'}</button>
      </div>
      {raw && <div className="raw">{(t.raw ?? '').replace('[Web발신]\n', '')}</div>}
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

/** 이미 분류된(또는 무시한) 문자 거래를 찾아 고친다. 최근 순, 검색은 가맹점·상대방. */
function FixList() {
  const txs = useApp((s) => s.txs);
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(20);
  const [edit, setEdit] = useState<AppTx | null>(null);
  const list = useMemo(() => {
    const k = normalizeMerchant(q).toLowerCase();
    return txs.filter((t) => t.source === 'sms' && t.status !== 'needs_review' && spendSign(t) !== 0 && t.amount > 0 &&
      (!k || normalizeMerchant(txName(t)).toLowerCase().includes(k)));
  }, [txs, q]);
  return (
    <Section title="분류 고치기" aside="누르면 바꿀 수 있어요">
      <div className="fixsearch">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(20); }} placeholder="가맹점·상대방 검색" aria-label="가맹점 검색" />
      </div>
      {list.slice(0, limit).map((t) => (
        <button key={t.id} className="press fixrow num" onClick={() => setEdit(t)}>
          <span className="n">{txName(t)}<small>{shortDate(kstDate(t.occurredAt))} · {txCategory(t)}{t.cancel && ' · 취소'}</small></span>
          <span className={`v${t.status === 'ignored' ? ' off' : ''}`}>{won(signedAmount(t))}</span>
        </button>
      ))}
      {list.length === 0 && <div className="empty"><div>찾는 거래가 없어요.</div></div>}
      {list.length > limit && <button className="btn sub fixmore" onClick={() => setLimit(limit + 30)}>더 보기 ({list.length - limit}건 남음)</button>}
      {edit && <ReclassifySheet t={edit} onClose={() => setEdit(null)} />}
    </Section>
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
      <div className="stickytop">
      <header className="top"><h1 className="title">분류</h1><span className="date num">대기 {pending.length}건</span></header>
      <p className="demo-note" style={{ marginBottom: 0 }}>한 번 고르면 같은 가맹점은 다음부터 자동으로 분류돼요.{learned.length > 0 && ` 학습한 규칙 ${learned.length}개.`}</p>
      </div>
      <Section title="분류 대기" aside="강조된 칩이 추천">
        {pending.length ? pending.map((t) => <ReviewCard key={t.id} t={t} freq={freq} />) : (
          <div className="empty"><CircleCheck className="i" aria-hidden /><div>모두 분류했어요.</div><small>새 문자가 오면 여기에 모여요.</small></div>
        )}
      </Section>
      <FixList />
    </>
  );
}
