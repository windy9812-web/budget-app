import { monthlySeries } from '../domain/analysis';
import { signedAmount, summarizeBudget } from '../domain/summary';
import { budgetMonthOf } from '../domain/period';
import { parseSms } from '../domain/sms/route';
import { testConfig } from '../domain/sms/test-config';
import { createAppStore } from '../state/store';
import { BACKUP_APP, parseBackup } from './backup';
import type { AppTx } from './demo';
import { ingestSms } from './sms-ingest';
import { fixCancelTxs, parseSnapshot, toSnapshot } from './snapshot';

const T0 = Date.parse('2026-12-24T12:31:00+09:00');
const sms = (head: string, receivedAt = T0, sender = '15889955') =>
  ({ sender, receivedAt, text: `[Web발신]\n${head}\n홍*동님\n12,000원 일시불\n12/24 12:30\n이마트 OO점\n누적100,000원` });
const total = (txs: AppTx[]) => {
  const period = budgetMonthOf('2026-12-24');
  const s = summarizeBudget({ txs, caps: [{ l1: '변동비', l2: '마트', cap: 100_000 }], period, today: '2026-12-24' });
  return [s.variable.used, monthlySeries(txs, [period.key])[0]!.변동비];
};
/** 예전 버전이 저장한 모양: 취소 문자를 승인(지출)으로 기록 */
const wrong = (t: AppTx): AppTx => ({ ...t, kind: 'card_approval', direction: 'out', cancel: false });

describe('취소 문자는 어떤 모양이든 취소', () => {
  it.each(['우리(5678)취소', '우리(5678)승인취소', '우리카드(5678)승인취소', '우리카드(5678) 승인취소', '우리카드(5678)승인 취소', '우리카드(5678)체크승인취소',
    '우리카드(5678)체크취소', '우리(5678)취소완료', '우리(5678)매출취소', '승인취소 우리(5678)', '취소완료 우리(5678)', '체크승인취소 우리(5678)'])('우리카드 %s', (h) => {
    expect(parseSms(sms(h), testConfig)).toMatchObject({ kind: 'card_cancel', direction: 'in', amount: 12_000, cardTail: '5678' });
  });
  it.each(['삼성5678취소 홍*동', '삼성5678승인취소 홍*동'])('삼성카드 %s', (h) => {
    expect(parseSms(sms(h, T0, '15888900'), testConfig)).toMatchObject({ kind: 'card_cancel', direction: 'in', amount: 12_000 });
  });
  it.each(['우리(5678)승인', '우리카드(5678)체크승인', '우리(5678)매출접수'])('%s 는 그대로 승인', (h) => {
    expect(parseSms(sms(h), testConfig)).toMatchObject({ kind: 'card_approval', direction: 'out' });
  });
});

describe('결제 후 취소하면 합계가 0', () => {
  const { added } = ingestSms([sms('우리카드(5678)승인'), sms('우리카드(5678)승인취소', T0 + 60_000)], [], testConfig, [], T0 + 60_000);
  it('새로 읽은 문자', () => {
    expect(added).toHaveLength(2);
    expect(total(added)).toEqual([0, 0]);
    expect(added.map(signedAmount)).toEqual([12_000, -12_000]);
  });
  it('이미 두 번 더해져 저장된 기록도 저장본·가져오기 파일을 읽을 때 바로잡는다', () => {
    const stored = [added[0]!, wrong(added[1]!)];
    expect(total(stored)).toEqual([24_000, 24_000]);
    const snap = toSnapshot({ ...createAppStore('2026-12-24').getState(), txs: stored }, 1);
    expect(total(parseSnapshot(JSON.parse(JSON.stringify(snap)))!.txs)).toEqual([0, 0]);
    const b = parseBackup({ app: BACKUP_APP, v: 2, savedAt: 1, data: { txs: stored } });
    expect(total(b!.txs!)).toEqual([0, 0]);
  });
  it('사용자가 고친 분류·무시는 그대로 두고, 승인·직접 입력은 건드리지 않는다', () => {
    const c = wrong(added[1]!);
    const manual = { ...added[0]!, source: 'manual', kind: 'manual', raw: undefined } as AppTx;
    const out = fixCancelTxs([{ ...c, l2: '쇼핑' }, { ...c, status: 'ignored' }, added[0]!, manual]);
    expect(out[0]).toMatchObject({ l2: '쇼핑', cancel: true, direction: 'in', kind: 'card_cancel' });
    expect(out[1]).toMatchObject({ status: 'ignored', cancel: true });
    expect(out[2]).toBe(added[0]);
    expect(out[3]).toBe(manual);
  });
});
