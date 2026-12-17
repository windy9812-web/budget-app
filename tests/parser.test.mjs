// 실행: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, parseMany, guessCategory, normalizeMerchant } from '../js/parser.js';

const NOW = new Date(2026, 11, 17, 20, 0); // 2026-12-17 20:00

const cases = [
  {
    name: '신한카드',
    text: '[Web발신]\n신한카드(1234)승인\n홍*동\n12,500원(일시불)\n12/17 13:45\n스타벅스 강남역점\n누적1,234,560원',
    amount: 12500, merchant: '스타벅스 강남역점', m: 11, d: 17, h: 13,
  },
  {
    name: 'KB국민카드',
    text: '[Web발신]\nKB국민카드1234승인\n홍*동님\n8,900원 일시불\n12/16 09:12\nGS25역삼점\n누적345,000원',
    amount: 8900, merchant: 'GS25역삼점', m: 11, d: 16, h: 9,
  },
  {
    name: '삼성카드 (날짜 뒤 같은 줄에 가맹점)',
    text: '[Web발신]\n삼성카드 승인 1234\n45,000원 일시불\n12/15 19:30 교촌치킨\n누적 512,300원',
    amount: 45000, merchant: '교촌치킨', m: 11, d: 15, h: 19,
  },
  {
    name: '현대카드',
    text: '[Web발신]\n현대카드 M 승인\n홍*동\n32,800원 일시불\n12/14 22:05\n쿠팡\n누적 1,000,000원',
    amount: 32800, merchant: '쿠팡', m: 11, d: 14, h: 22,
  },
  {
    name: '할부',
    text: '[Web발신]\n롯데카드 승인\n홍*동\n1,200,000원 3개월\n12/10 15:00\n하이마트',
    amount: 1200000, merchant: '하이마트', m: 11, d: 10, h: 15,
  },
  {
    name: '연도 넘어감 (1월에 12월 문자)',
    now: new Date(2027, 0, 2, 10, 0),
    text: '[Web발신]\n우리카드 승인\n9,000원\n12/31 23:10\n메가커피',
    amount: 9000, merchant: '메가커피', m: 11, d: 31, h: 23, y: 2026,
  },
];

for (const c of cases) {
  test(c.name, () => {
    const r = parseMessage(c.text, c.now || NOW);
    assert.ok(r, 'parsed');
    assert.equal(r.amount, c.amount);
    assert.equal(r.merchant, c.merchant);
    assert.equal(r.date.getMonth(), c.m);
    assert.equal(r.date.getDate(), c.d);
    assert.equal(r.date.getHours(), c.h);
    if (c.y) assert.equal(r.date.getFullYear(), c.y);
    assert.equal(r.cancel, false);
  });
}

test('취소 문자 감지', () => {
  const r = parseMessage('[Web발신]\n신한카드(1234)취소\n홍*동\n12,500원\n12/17 14:00\n스타벅스', NOW);
  assert.equal(r.cancel, true);
  assert.equal(r.amount, 12500);
});

test('여러 문자 한꺼번에', () => {
  const text = cases.slice(0, 4).map(c => c.text).join('\n');
  const rs = parseMany(text, NOW);
  assert.equal(rs.length, 4);
  assert.deepEqual(rs.map(r => r.amount), [12500, 8900, 45000, 32800]);
});

test('빈 줄로 구분된 여러 문자', () => {
  const text = '신한카드 승인 5,000원 12/17 08:00 이디야\n\n신한카드 승인 7,000원 12/17 12:00 김밥천국';
  const rs = parseMany(text, NOW);
  assert.equal(rs.length, 2);
  assert.equal(rs[1].merchant, '김밥천국');
});

test('금액 없으면 null', () => {
  assert.equal(parseMessage('안녕하세요', NOW), null);
});

test('카테고리 추측과 학습', () => {
  const ids = ['food', 'cafe', 'mart', 'transport', 'shopping', 'etc'];
  assert.equal(guessCategory('스타벅스 강남역점', {}, ids), 'cafe');
  assert.equal(guessCategory('GS25역삼점', {}, ids), 'mart');
  assert.equal(guessCategory('카카오T택시', {}, ids), 'transport');
  assert.equal(guessCategory('알수없는가게', {}, ids), 'etc');
  const learned = { [normalizeMerchant('알수없는가게')]: 'food' };
  assert.equal(guessCategory('알수없는가게', learned, ids), 'food');
  assert.equal(normalizeMerchant('스타벅스 강남역점'), '스타벅스');
});
