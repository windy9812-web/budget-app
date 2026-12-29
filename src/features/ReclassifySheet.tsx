import { X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeMerchant } from '../domain/classify/merchant-rules';
import { won } from '../domain/money';
import { signedAmount } from '../domain/summary';
import type { Category } from '../domain/sms/types';
import { kstDate } from '../domain/time';
import type { AppTx } from '../data/demo';
import { useApp } from '../state/store';
import { shortDate } from '../ui/kit';
import { TAX_LABEL, TAX_TYPES } from '../domain/classify/tax-rules';

const GROUPS: { title: string; items: Category[] }[] = [
  { title: '변동비', items: ['마트', '카페&외식', '배달', '쇼핑', '편의점', '차량', '교통', '의료', '문화', '기타'].map((l2) => ({ l1: '변동비', l2 })) },
  { title: '고정비', items: [{ l1: '고정비', l2: '공과금' }, { l1: '고정비', l2: '관리비' }] },
  { title: '아이생활비', items: [{ l1: '아이생활비', l2: '용돈' }, { l1: '아이생활비', l2: '생활비 지원' }] },
  { title: TAX_LABEL, items: TAX_TYPES.map((l2) => ({ l1: '세금', l2 })) },
];

export const txName = (t: AppTx) => t.merchant ?? t.counterparty ?? (t.source === 'manual' ? (t.memo ? `${t.l2 ?? ''} ${t.memo}`.trim() : t.l2 ?? '직접 입력') : '알 수 없는 문자');
export const txCategory = (t: AppTx) =>
  t.status === 'ignored' ? '무시됨' : t.status === 'needs_review' ? '분류 대기' : t.l1 === '변동비' ? (t.l2 ?? '기타') : `${t.l1 ?? ''}·${t.l2 ?? ''}`;

/** 잘못 분류된 거래 고치기: 항목 1탭 → 바로 적용. 같은 가맹점 전체 + 학습은 선택. */
export function ReclassifySheet({ t, onClose }: { t: AppTx; onClose: () => void }) {
  const txs = useApp((s) => s.txs);
  const reclassify = useApp((s) => s.reclassify);
  const key = t.merchant ? normalizeMerchant(t.merchant) : undefined;
  const same = txs.filter((x) => x.source === 'sms' && x.status !== 'ignored' &&
    (key ? x.merchant !== undefined && normalizeMerchant(x.merchant) === key : t.counterparty !== undefined && x.counterparty === t.counterparty)).length;
  // 세금 종류는 건마다 다를 수 있어 기본은 한 건만
  const [all, setAll] = useState(same > 1 && t.l1 !== '세금');
  const manual = t.source === 'manual';
  const groups = manual || t.l1 === '세금' ? [GROUPS[GROUPS.length - 1]!, ...(manual ? [] : GROUPS.slice(0, -1))] : GROUPS;
  const apply = (c: Category | 'ignore') => { reclassify(t.id, c, all); onClose(); };
  const current = (c: Category) => t.status === 'confirmed' && t.l1 === c.l1 && t.l2 === c.l2;

  // 목록 카드 안에서 열려도 화면 전체를 덮도록 body에 띄운다
  return createPortal(
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="분류 고치기" onClick={(e) => e.stopPropagation()}>
        <div className="sh"><h3>분류 고치기</h3><button className="iconbtn" onClick={onClose} aria-label="닫기"><X className="i" /></button></div>
        <div className="field num">
          <span className="n">{txName(t)}<small>{shortDate(kstDate(t.occurredAt))} · 지금 {txCategory(t)}{t.cancel && ' · 취소'}</small></span>
          <b>{won(signedAmount(t))}</b>
        </div>
        {same > 1 && (
          <label className="field check">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            <span className="n">같은 {key ? '가맹점' : '상대방'} {same}건 모두 바꾸기<small>{key ? '다음에 오는 문자도 이렇게 분류해요' : '은행 이체는 이미 있는 기록만 바꿔요'}</small></span>
          </label>
        )}
        {groups.map((g) => (
          <div key={g.title} className="regroup">
            <div className="rt">{g.title}</div>
            <div className="chips" role="group" aria-label={`${g.title}로 바꾸기`}>
              {g.items.map((c) => (
                <button key={c.l2} className={`chip${current(c) ? ' rec' : ''}`} aria-pressed={current(c)} onClick={() => apply(c)}>{c.l2}</button>
              ))}
            </div>
          </div>
        ))}
        {!manual && <div className="regroup">
          <div className="rt">지출 아님</div>
          <div className="chips"><button className={`chip ghost${t.status === 'ignored' ? ' rec' : ''}`} onClick={() => apply('ignore')}>무시(내 계좌 이체 등)</button></div>
        </div>}
        {t.raw && <div className="raw" style={{ margin: '12px 16px 0' }}>{t.raw.replace('[Web발신]\n', '')}</div>}
      </div>
    </div>,
    document.body,
  );
}
