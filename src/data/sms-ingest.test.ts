import { createAppStore } from '../state/store';
import { testConfig } from '../domain/sms/test-config';
import { demoProfile } from './demo';
import type { AppTx } from './demo';
import { domainConfigOf, isSmsSettings, smsSettingsReady, type SmsSettings } from '../domain/sms-settings';
import { ingestSms, receivedAtOf, smsKey, syncSince } from './sms-ingest';
import { BACKUP_APP, parseBackup, summarizeBackup } from './backup';

const DAY = 86_400_000;
const T0 = Date.parse('2026-12-20T12:30:00+09:00');
const card = (merchant: string, amount: number, mmdd = '12/20', hm = '12:30') =>
  `[Web발신]\n우리(5678)승인\n홍*동님\n${amount.toLocaleString('ko-KR')}원 일시불\n${mmdd} ${hm}\n${merchant}\n누적100,000원`;
const msg = (text: string, receivedAt = T0, sender = '15889955') => ({ sender, text, receivedAt });

describe('새 문자 → 거래', () => {
  it('카드 승인은 분류해서 넣고, 안내 문자는 넣지 않는다', () => {
    const r = ingestSms([msg(card('이마트 OO점', 12_000)), msg('', T0 + 1)], [], testConfig, [], T0 + 10);
    expect(r.added).toHaveLength(1);
    expect(r.added[0]).toMatchObject({ source: 'sms', amount: 12_000, l1: '변동비', l2: '마트', status: 'confirmed' });
    expect(receivedAtOf(r.added[0]!)).toBe(T0);
    expect(r.ignored).toBe(1);
    expect(r.readAt).toBe(T0 + 1);
  });
  it('가져오기 파일로 이미 넣은 문자(id sms-<수신시각>-<번호>)는 다시 넣지 않는다', () => {
    const text = card('이마트 OO점', 12_000);
    const existing = { id: `sms-${T0}-7`, source: 'sms', raw: text.replace(/\n/g, '\r\n') } as AppTx;
    const r = ingestSms([msg(text)], [existing], testConfig, [], T0);
    expect(r.added).toHaveLength(0);
    expect(r.duplicate).toBe(1);
  });
  it('같은 묶음 안의 같은 문자도 한 번만', () => {
    const r = ingestSms([msg(card('이마트 OO점', 12_000)), msg(card('이마트 OO점', 12_000))], [], testConfig, [], T0);
    expect(r.added).toHaveLength(1);
  });
  it('수신 시각이 다르면 같은 금액·가맹점이라도 다른 거래', () => {
    const r = ingestSms([msg(card('이마트 OO점', 12_000)), msg(card('이마트 OO점', 12_000, '12/20', '12:31'), T0 + 60_000)], [], testConfig, [], T0 + DAY);
    expect(r.added).toHaveLength(2);
    expect(new Set(r.added.map((t) => t.id)).size).toBe(2);
  });
  it('학습한 가맹점 규칙을 쓴다', () => {
    const r = ingestSms([msg(card('처음보는가게', 5_000))], [], testConfig, [{ match: '처음보는가게', l1: '변동비', l2: '카페&외식' }], T0);
    expect(r.added[0]).toMatchObject({ l2: '카페&외식', status: 'confirmed' });
  });
  it('모르는 가맹점은 분류 대기', () => {
    const r = ingestSms([msg(card('처음보는가게', 5_000))], [], testConfig, [], T0);
    expect(r.added[0]?.status).toBe('needs_review');
  });
  it('본문 공백 차이는 같은 문자로 본다', () => {
    expect(smsKey(1, 'a\r\nb ')).toBe(smsKey(1, 'a\nb'));
  });
});

describe('어디서부터 읽나', () => {
  it('마지막 읽은 시각과 기존 문자 거래 중 늦은 쪽 − 하루', () => {
    const txs = [{ id: `sms-${T0 - 5 * DAY}-1`, source: 'sms' } as AppTx, { id: 'entry-1', source: 'manual' } as AppTx];
    expect(syncSince(txs, 0, T0)).toBe(T0 - 6 * DAY);
    expect(syncSince(txs, T0 - DAY, T0)).toBe(T0 - 2 * DAY);
  });
  it('아무 기록이 없으면 45일 전', () => {
    expect(syncSince([], 0, T0)).toBe(T0 - 45 * DAY);
  });
});

const settings: SmsSettings = { utilityAccountTail: '000000', childName: '홍길동', selfNames: ['홍길순'], loanMatches: [{ id: 'me-insurance', interestMatch: ['약대'] }] };

describe('문자 설정', () => {
  it('끝자리와 아이 이름이 있어야 준비됨', () => {
    expect(smsSettingsReady(null)).toBe(false);
    expect(smsSettingsReady({ ...settings, utilityAccountTail: '' })).toBe(false);
    expect(smsSettingsReady({ ...settings, childName: ' ' })).toBe(false);
    expect(smsSettingsReady(settings)).toBe(true);
  });
  it('모양 검사', () => {
    expect(isSmsSettings(settings)).toBe(true);
    expect(isSmsSettings({ ...settings, selfNames: 'x' })).toBe(false);
    expect(isSmsSettings({ ...settings, loanMatches: [{ id: 1 }] })).toBe(false);
    expect(isSmsSettings({ ...settings, localMerchants: { 마트: [1] } })).toBe(false);
  });
  it('내 정보 + 문자 설정 → 해석 설정(분배·대출 낱말)', () => {
    const cfg = domainConfigOf(demoProfile, settings);
    expect(cfg.allocation).toEqual([
      { to: 'utility', amount: demoProfile.allocation.utility },
      { to: 'child', amount: demoProfile.allocation.child },
      { to: 'living', amount: demoProfile.allocation.living },
    ]);
    expect(cfg.smsSenders.wooriCard).toBe('15889955');
    const withMatch = cfg.loans.find((l) => l.interestMatch);
    expect(withMatch?.id).toBe('me-insurance');
  });
});

describe('스토어에 넣기', () => {
  it('새 거래를 앞에 넣고 마지막 읽은 시각을 올린다(내려가지 않음)', () => {
    const store = createAppStore('2026-12-20');
    const before = store.getState().txs.length;
    const r = ingestSms([msg(card('이마트 OO점', 12_000))], [], testConfig, [], T0);
    store.getState().addSmsTxs(r.added, T0);
    expect(store.getState().txs.length).toBe(before + 1);
    expect(store.getState().smsLastReadAt).toBe(T0);
    store.getState().addSmsTxs(r.added, T0 - DAY); // 같은 거래 다시 + 더 이른 시각
    expect(store.getState().txs.length).toBe(before + 1);
    expect(store.getState().smsLastReadAt).toBe(T0);
  });
});

describe('가져오기 파일의 문자 설정', () => {
  const file = (data: Record<string, unknown>) => ({ app: BACKUP_APP, v: 2, savedAt: 1, data });
  it('문자 설정만 든 파일도 읽고, 기록은 건드리지 않고 설정만 넣는다', () => {
    const b = parseBackup(file({ smsSettings: settings }));
    expect(b?.smsSettings).toEqual(settings);
    expect(summarizeBackup(b!).sms).toBe(true);
    const store = createAppStore('2026-12-20');
    store.getState().startReal({ ...demoProfile, mode: 'real' }, 0);
    store.getState().addEntry({ type: 'bonus', amount: 1_000, date: '2026-12-20' });
    store.getState().importBackup(b!, { txs: false, caps: false, profile: false, sms: true });
    expect(store.getState().smsSettings).toEqual(settings);
    expect(store.getState().txs).toHaveLength(1);
  });
  it('모양이 틀린 문자 설정이면 파일 전체 거절', () => {
    expect(parseBackup(file({ smsSettings: { childName: '홍길동' } }))).toBeNull();
  });
});
