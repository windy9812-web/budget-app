import { createAppStore } from '../state/store';
import { parseSnapshot, SNAPSHOT_VERSION, toSnapshot } from './snapshot';

describe('저장본(snapshot)', () => {
  it('저장할 데이터만 담고 today·함수는 뺀다', () => {
    const s = createAppStore('2026-12-18').getState();
    const snap = toSnapshot(s, 1_000);
    expect(snap.v).toBe(SNAPSHOT_VERSION);
    expect(snap.savedAt).toBe(1_000);
    expect(Object.keys(snap.data).sort()).toEqual(['capHistory', 'caps', 'learned', 'minusBalance', 'minusHistory', 'onboarded', 'profile', 'repayments', 'smsLastReadAt', 'smsSettings', 'txs']);
    expect(JSON.stringify(snap)).not.toContain('"today"');
  });
  it('JSON 왕복 후 그대로 읽힌다', () => {
    const s = createAppStore('2026-12-18').getState();
    const back = parseSnapshot(JSON.parse(JSON.stringify(toSnapshot(s, 1))));
    expect(back).toEqual(toSnapshot(s, 1).data);
  });
  it('모양이 틀리거나 모르는 버전이면 null', () => {
    const s = createAppStore('2026-12-18').getState();
    const ok = toSnapshot(s, 1);
    expect(parseSnapshot(null)).toBeNull();
    expect(parseSnapshot({ ...ok, v: 99 })).toBeNull();
    expect(parseSnapshot({ ...ok, data: { ...ok.data, txs: 'x' } })).toBeNull();
    expect(parseSnapshot({ ...ok, data: { ...ok.data, minusBalance: 1.5 } })).toBeNull();
  });
});

describe('저장본 v1 → v2 이전', () => {
  it('v1(프로필 없음)은 데모 프로필 + 시작 화면 지난 것으로 읽는다', () => {
    const s = createAppStore('2026-12-18').getState();
    const v2 = toSnapshot(s, 1);
    const { profile: _p, onboarded: _o, ...v1data } = v2.data;
    const back = parseSnapshot({ v: 1, savedAt: 1, data: v1data });
    expect(back?.profile.mode).toBe('demo');
    expect(back?.onboarded).toBe(true);
    expect(back?.txs.length).toBe(s.txs.length);
  });
  it('v2 프로필 모양이 틀리면 null', () => {
    const s = createAppStore('2026-12-18').getState();
    const v2 = toSnapshot(s, 1);
    expect(parseSnapshot({ ...v2, data: { ...v2.data, profile: { mode: 'real' } } })).toBeNull();
  });
});

describe('중분류 이름 변경(주유 → 차량)', () => {
  it('예전 저장본의 거래·상한·학습 규칙·상한 이력이 새 이름으로 읽힌다', () => {
    const s = createAppStore('2026-12-18').getState();
    const snap = JSON.parse(JSON.stringify(toSnapshot(s, 1)).replaceAll('"차량"', '"주유"'));
    snap.data.learned = [{ match: 'OO주유소', l1: '변동비', l2: '주유' }];
    snap.data.capHistory = [{ date: '2026-12-01', month: '2026-11', l2: '주유', from: 1, to: 2 }];
    const back = parseSnapshot(snap)!;
    const all = JSON.stringify([back.txs, back.caps, back.learned, back.capHistory]);
    expect(all).not.toContain('"주유"');
    expect(back.caps.some((c) => c.l2 === '차량')).toBe(true);
    expect(back.learned[0]!.l2).toBe('차량');
    expect(back.capHistory[0]!.l2).toBe('차량');
  });
});

describe('저장본 v2 → v3: 세금&범칙금 옮기기(한 번만)', () => {
  const tx = (o: Record<string, unknown>) => ({ id: String(Math.random()), amount: 1000, occurredAt: 1, direction: 'out', source: 'sms', status: 'confirmed', ...o });
  it('세금·범칙금으로 보이는 문자 거래만 옮기고, 무시·직접 입력은 그대로', () => {
    const s = createAppStore('2026-12-18').getState();
    const snap = JSON.parse(JSON.stringify(toSnapshot(s, 1)));
    snap.v = 2;
    snap.data.txs = [
      tx({ counterparty: '서울(재산세)', l1: '고정비', l2: '공과금', l3: '기타' }),
      tx({ counterparty: '경찰청_홍길동', status: 'needs_review' }),
      tx({ merchant: '지자체세입금 (카카', l1: '변동비', l2: '기타', status: 'needs_review' }),
      tx({ counterparty: '경찰청_홍길동', status: 'ignored' }),
      tx({ counterparty: '카라반', l1: '고정비', l2: '공과금' }),
    ];
    const t = parseSnapshot(snap)!.txs;
    expect(t.map((x) => [x.l1, x.l2, x.status])).toEqual([
      ['세금', '재산세', 'confirmed'], ['세금', '범칙금·과태료', 'confirmed'], ['세금', '기타 세금', 'confirmed'],
      [undefined, undefined, 'ignored'], ['고정비', '공과금', 'confirmed'],
    ]);
    expect(t[0]!.l3).toBeUndefined();
  });
  it('v3 저장본은 다시 옮기지 않는다(사용자가 고친 분류 유지)', () => {
    const s = createAppStore('2026-12-18').getState();
    const snap = JSON.parse(JSON.stringify(toSnapshot(s, 1)));
    snap.data.txs = [tx({ counterparty: '경찰청_홍길동', l1: '고정비', l2: '공과금' })];
    expect(parseSnapshot(snap)!.txs[0]!.l1).toBe('고정비');
  });
});

describe('저장본 v3 → v4 이전(문자 자동 읽기)', () => {
  it('v3에는 문자 설정이 없다 → 설정 전(null)·0으로 읽고 거래는 그대로', () => {
    const s = createAppStore('2026-12-18').getState();
    const { smsSettings: _a, smsLastReadAt: _b, ...v3data } = toSnapshot(s, 1).data;
    const back = parseSnapshot({ v: 3, savedAt: 1, data: v3data });
    expect(back?.smsSettings).toBeNull();
    expect(back?.smsLastReadAt).toBe(0);
    expect(back?.txs).toEqual(s.txs);
  });
  it('v4 문자 설정 모양이 틀리면 null', () => {
    const ok = toSnapshot(createAppStore('2026-12-18').getState(), 1);
    expect(parseSnapshot({ ...ok, data: { ...ok.data, smsSettings: { childName: 1 } } })).toBeNull();
    expect(parseSnapshot({ ...ok, data: { ...ok.data, smsLastReadAt: 'x' } })).toBeNull();
    const good = { utilityAccountTail: '000000', childName: '홍길동', selfNames: ['김철수'] };
    expect(parseSnapshot({ ...ok, data: { ...ok.data, smsSettings: good } })?.smsSettings).toEqual(good);
  });
});
