import samples from '../../../tests/fixtures/sms/samples.json';
import { processSms } from './route';
import { kstEpoch, kstParts } from '../time';
import { testConfig as cfg } from './test-config';

type Sample = { sender: string; text: string; receivedAt?: string; expected: Record<string, unknown> };
const DEFAULT_RECEIVED = Date.parse('2026-12-18T12:00:00+09:00');

const groups = Object.entries(samples).filter(([k]) => !k.startsWith('_')) as [string, Sample[]][];

describe.each(groups)('골든 픽스처: %s', (_name, list) => {
  it.each(list.map((s, i) => [i, s] as const))('#%i', (_i, s) => {
    const r = processSms({ sender: s.sender, text: s.text, receivedAt: s.receivedAt ? Date.parse(s.receivedAt) : DEFAULT_RECEIVED }, cfg);
    const e = s.expected;
    expect(r.kind).toBe(e.kind);
    if (e.amount !== undefined) expect(r.amount).toBe(e.amount);
    for (const key of ['merchant', 'counterparty', 'account', 'l1', 'l3', 'loanId', 'status'] as const) {
      if (e[key] !== undefined) expect(r[key]).toBe(e[key]);
    }
    if (e.l2 === 'needs_review') {
      expect(r.status).toBe('needs_review');
      expect(r.l2).toBe('기타');
    } else if (e.l2 !== undefined) {
      expect(r.l2).toBe(e.l2);
      expect(r.status).toBe('confirmed');
    }
    if (typeof e.datetime === 'string') {
      const p = kstParts(r.occurredAt);
      const [, mo, d] = e.datetime.match(/(\d{2})\/(\d{2})/) ?? [];
      const [, hh, mm] = e.datetime.match(/(\d{2}):(\d{2})/) ?? [];
      expect([p.m, p.d]).toEqual([Number(mo), Number(d)]);
      expect([p.hh, p.mm]).toEqual([Number(hh), Number(mm)]);
    }
  });
});

const at = (iso: string) => Date.parse(iso);
const card = (body: string) => `[Web발신]\n${body}`;

describe('문자 경계 사례', () => {
  it('12월 승인 문자를 1월에 받으면 연도는 전년', () => {
    const r = processSms({ sender: '15889955', receivedAt: at('2027-01-02T09:00:00+09:00'), text: card('우리(5678)승인\n홍*동님\n8,500원 일시불\n12/31 23:50\n씨유(CU)OO점\n누적1,000원') }, cfg);
    expect(r.occurredAt).toBe(kstEpoch(2026, 12, 31, 23, 50));
  });
  it('우리카드 취소 문자는 card_cancel', () => {
    const r = processSms({ sender: '15889955', receivedAt: DEFAULT_RECEIVED, text: card('우리(5678)취소\n홍*동님\n8,500원 일시불\n12/17 06:20\n씨유(CU)OO점\n누적1,226,060원') }, cfg);
    expect(r.kind).toBe('card_cancel');
    expect(r.amount).toBe(8500);
    expect(r.direction).toBe('in');
  });
  it('우리카드 체크승인도 승인으로 처리하고 cardKind=check', () => {
    const r = processSms({ sender: '15889955', receivedAt: DEFAULT_RECEIVED, text: card('우리카드(3333)체크승인\n홍*동님\n4,500원\n12/18 08:10\n스타벅스OO\n') }, cfg);
    expect(r.kind).toBe('card_approval');
    expect(r.cardKind).toBe('check');
    expect(r.l2).toBe('카페&외식');
    expect(r.l3).toBe('카페');
  });
  it('이마트24는 편의점, 이마트는 마트', () => {
    const mk = (m: string) => processSms({ sender: '15889955', receivedAt: DEFAULT_RECEIVED, text: card(`우리(5678)승인\n홍*동님\n1,000원 일시불\n12/17 10:00\n${m}\n누적1원`) }, cfg);
    expect([mk('이마트24 OO점').l2, mk('이마트24 OO점').l3]).toEqual(['편의점', '이마트24']);
    expect([mk('이마트 OO점').l2, mk('이마트 OO점').l3]).toEqual(['마트', '이마트']);
  });
  it('KTX는 교통/기차, KT는 통신비', () => {
    const mk = (m: string) => processSms({ sender: '15889955', receivedAt: DEFAULT_RECEIVED, text: card(`우리(5678)승인\n홍*동님\n1,000원 일시불\n12/17 10:00\n${m}\n누적1원`) }, cfg);
    expect([mk('코레일KTX').l2, mk('코레일KTX').l3]).toEqual(['교통', '기차']);
    expect(mk('KTX모바일').l3).toBe('기차');
    expect([mk('KT-000002').l1, mk('KT-000002').l3]).toEqual(['고정비', '통신비']);
    expect(mk('SKT-통신').l3).toBe('통신비');
  });
  it('personal localMerchants로 단골 가맹점 분류', () => {
    const r = processSms({ sender: '15889955', receivedAt: DEFAULT_RECEIVED, text: card('우리(5678)승인\n홍*동님\n30,000원 일시불\n12/17 19:00\n단골식당\n누적1원') }, cfg);
    expect([r.l2, r.l3]).toEqual(['카페&외식', '단골식당']);
  });
  it('학습된 규칙이 기본 사전보다 우선', () => {
    const r = processSms({ sender: '15889955', receivedAt: DEFAULT_RECEIVED, text: card('우리(5678)승인\n홍*동님\n1,000원 일시불\n12/17 10:00\n씨유(CU)OO점\n누적1원') }, cfg,
      { learned: [{ match: '씨유(CU)OO점', l1: '변동비', l2: '카페&외식', l3: '기타' }] });
    expect(r.l2).toBe('카페&외식');
  });
  it('모르는 발신번호·형식은 예외 없이 needs_review', () => {
    expect(processSms({ sender: '0212345678', receivedAt: DEFAULT_RECEIVED, text: '안녕하세요' }, cfg).status).toBe('ignored');
    const r = processSms({ sender: '15889955', receivedAt: DEFAULT_RECEIVED, text: '[Web발신]\n우리카드 이벤트 안내' }, cfg);
    expect(r.kind).toBe('unknown');
    expect(r.status).toBe('needs_review');
  });
});

describe('우리은행 출금 분류', () => {
  const bank = (lines: string, receivedAt = DEFAULT_RECEIVED) => processSms({ sender: '15885000', receivedAt, text: `[Web발신]\n${lines}` }, cfg);
  it('아이 이름 + 용돈 금액 → 아이생활비/용돈', () => {
    const r = bank('우리 12/21 09:00\n*123456\n출금 100,000원\n홍길동\n잔액 1,000원');
    expect([r.l1, r.l2, r.status]).toEqual(['아이생활비', '용돈', 'confirmed']);
  });
  it('아이 이름 + 생활비 지원 금액(시작월 이후) → 생활비 지원', () => {
    const r = bank('우리 12/22 09:00\n*123456\n출금 500,000원\n홍길동\n잔액 1,000원');
    expect([r.l1, r.l2]).toEqual(['아이생활비', '생활비 지원']);
  });
  it('아이 이름이지만 금액이 다르면 needs_review', () => {
    const r = bank('우리 12/22 09:00\n*123456\n출금 77,000원\n홍길동\n잔액 1,000원');
    expect([r.l1, r.status]).toEqual(['아이생활비', 'needs_review']);
  });
  it('공과금통장 외 출금은 needs_review', () => {
    const r = bank('우리 12/22 09:00\n*999999\n출금 10,000원\n아무개\n잔액 1,000원');
    expect(r.status).toBe('needs_review');
  });
  it('입금 문자는 direction=in, needs_review', () => {
    const r = bank('우리 12/21 08:00\n*000000\n입금 1,000,000원\n홍*동\n잔액 2,000,000원');
    expect([r.kind, r.direction, r.status]).toEqual(['bank_deposit', 'in', 'needs_review']);
    expect(r.balance).toBe(2_000_000);
  });
});

describe('가스요금 → 관리비', () => {
  const bank = (who: string, tail: string) => processSms({ sender: '15885000', receivedAt: DEFAULT_RECEIVED, text: `[Web발신]\n우리 12/10 09:00\n*${tail}\n출금 50,000원\n${who}\n잔액 1,000원` }, cfg);
  it('공과금통장이 아닌 계좌에서 나가도 가스요금은 관리비', () => {
    expect([bank('서울도시가스', '999999').l2, bank('서울도시가스', '999999').l3, bank('서울도시가스', '999999').status]).toEqual(['관리비', '가스요금', 'confirmed']);
  });
  it('가스사 이름(삼천리·예스코)도 인식', () => {
    expect(bank('삼천리', '000000').l3).toBe('가스요금');
    expect(bank('예스코', '000000').l3).toBe('가스요금');
  });
});

describe('실제 형식: 상대방이 정확히 "가스"', () => {
  it('"가스" → 관리비/가스요금', () => {
    const r = processSms({ sender: '15885000', receivedAt: DEFAULT_RECEIVED, text: '[Web발신]\n우리 12/05 09:00\n*000000\n출금 63,200원\n가스\n잔액 1,000원' }, cfg);
    expect([r.l1, r.l2, r.l3, r.status]).toEqual(['고정비', '관리비', '가스요금', 'confirmed']);
  });
});
