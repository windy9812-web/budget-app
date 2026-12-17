import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, periodOf, summarize, crossedWarnings, noSpendStats, findCancelTarget, isDuplicate } from '../js/store.js';

const NOW = new Date(2026, 11, 17, 20, 0);
const tx = (d, amount, categoryId = 'food', extra = {}) => ({ id: Math.random() + '', ts: d.getTime(), amount, categoryId, merchant: 'x', ...extra });

test('기간: 시작일 1일', () => {
  const p = periodOf(NOW, 1);
  assert.equal(p.start.getDate(), 1); assert.equal(p.start.getMonth(), 11);
  assert.equal(p.end.getMonth(), 0); assert.equal(p.days, 31);
});

test('기간: 월급일 25일, 시작일 이전 날짜', () => {
  const p = periodOf(NOW, 25);
  assert.equal(p.start.getMonth(), 10); assert.equal(p.start.getDate(), 25);
  assert.equal(p.end.getMonth(), 11); assert.equal(p.end.getDate(), 25);
  const prev = periodOf(NOW, 25, -1);
  assert.equal(prev.start.getMonth(), 9);
});

test('기간: 31일 시작 + 2월은 말일로', () => {
  const p = periodOf(new Date(2027, 1, 15), 31);
  assert.equal(p.start.getMonth(), 0); assert.equal(p.start.getDate(), 31);
  assert.equal(p.end.getMonth(), 1); assert.equal(p.end.getDate(), 28);
});

test('하루 사용 가능 금액', () => {
  const s = defaultState(); // 총 예산 1,100,000
  s.txs.push(tx(new Date(2026, 11, 5), 150000));
  s.txs.push(tx(new Date(2026, 11, 17, 9), 10000));
  const r = summarize(s, NOW);
  assert.equal(r.totalBudget, 1100000);
  assert.equal(r.remainingDays, 15); // 17일~31일
  assert.equal(r.dailyBudget, Math.floor(950000 / 15));
  assert.equal(r.todayLeft, r.dailyBudget - 10000);
});

test('고정지출은 오늘 쓸 돈에서 빠지지 않음', () => {
  const s = defaultState();
  s.txs.push(tx(new Date(2026, 11, 17, 9), 50000, 'living', { fixed: true }));
  const r = summarize(s, NOW);
  assert.equal(r.todayLeft, r.dailyBudget);
});

test('80%, 100% 경고 단계 상승', () => {
  const s = defaultState();
  const before = summarize(s, NOW);
  s.txs.push(tx(new Date(2026, 11, 10), 65000, 'cafe')); // 81%
  const mid = summarize(s, NOW);
  assert.deepEqual(crossedWarnings(before, mid).map(w => [w.id, w.level]), [['cafe', 1]]);
  s.txs.push(tx(new Date(2026, 11, 11), 20000, 'cafe'));
  assert.deepEqual(crossedWarnings(mid, summarize(s, NOW)).map(w => [w.id, w.level]), [['cafe', 2]]);
});

test('무지출 스트릭', () => {
  const s = defaultState();
  s.txs.push(tx(new Date(2026, 11, 10, 12), 5000));
  s.txs.push(tx(new Date(2026, 11, 13, 12), 5000));
  s.txs.push(tx(new Date(2026, 11, 14, 12), 30000, 'living', { fixed: true })); // 고정지출은 무지출 유지
  const r = noSpendStats(s, NOW);
  assert.equal(r.streak, 3); // 14,15,16
  assert.equal(r.best, 3);
  assert.equal(r.noSpendDays, 5); // 첫 기록(10일)부터: 11,12,14,15,16
});

test('취소·중복 매칭', () => {
  const s = defaultState();
  const t = { ...tx(new Date(2026, 11, 17, 13, 45), 12500, 'cafe'), merchant: '스타벅스 강남역점' };
  s.txs.push(t);
  assert.equal(findCancelTarget(s, { amount: 12500, merchant: '스타벅스 강남역점', ts: NOW.getTime() }), t);
  assert.equal(isDuplicate(s, { amount: 12500, merchant: '스타벅스 강남역점', ts: t.ts + 10000 }), true);
  assert.equal(isDuplicate(s, { amount: 12500, merchant: '스타벅스 강남역점', ts: t.ts + 3600000 }), false);
});
