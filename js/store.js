// 데이터 저장과 예산 계산 (UI와 무관한 순수 로직)
import { normalizeMerchant } from './parser.js';

export const STORAGE_KEY = 'my-budget-v1';

export const DEFAULT_CATEGORIES = [
  { id: 'food', name: '식비', emoji: '🍚', budget: 300000 },
  { id: 'cafe', name: '카페·간식', emoji: '☕', budget: 80000 },
  { id: 'mart', name: '마트·편의점', emoji: '🛒', budget: 150000 },
  { id: 'transport', name: '교통', emoji: '🚌', budget: 100000 },
  { id: 'shopping', name: '쇼핑', emoji: '🛍️', budget: 150000 },
  { id: 'living', name: '생활·구독', emoji: '🏠', budget: 150000, fixedDefault: true },
  { id: 'health', name: '의료·운동', emoji: '💊', budget: 50000 },
  { id: 'culture', name: '문화·여가', emoji: '🎬', budget: 70000 },
  { id: 'etc', name: '기타', emoji: '📦', budget: 50000 },
];

export function defaultState() {
  return {
    version: 1,
    settings: { startDay: 1, noSpendGoal: 8, notify: false },
    categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
    txs: [], // { id, ts, amount, categoryId, merchant, memo, impulse, fixed, source, card }
    merchantMap: {}, // 정규화된 가맹점명 → categoryId (사용자 선택 학습)
  };
}

export function loadState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    const d = defaultState();
    return {
      ...d, ...s,
      settings: { ...d.settings, ...(s.settings || {}) },
      categories: Array.isArray(s.categories) && s.categories.length ? s.categories : d.categories,
      txs: Array.isArray(s.txs) ? s.txs : [],
      merchantMap: s.merchantMap || {},
    };
  } catch {
    return defaultState();
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  storage?.setItem(STORAGE_KEY, JSON.stringify(state));
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- 날짜 ----------
export const DAY = 86400000;
export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();

/** startDay(월급일 등)를 기준으로 date가 속한 예산 기간 [start, end) */
export function periodOf(date, startDay = 1, offset = 0) {
  const d = new Date(date);
  let y = d.getFullYear(), m = d.getMonth();
  const sd = (yy, mm) => Math.min(startDay, daysInMonth(yy, mm));
  if (d.getDate() < sd(y, m)) { m -= 1; if (m < 0) { m = 11; y -= 1; } }
  m += offset;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  const start = new Date(y, m, sd(y, m));
  let ny = y, nm = m + 1; if (nm > 11) { nm = 0; ny += 1; }
  const end = new Date(ny, nm, sd(ny, nm));
  return { start, end, days: Math.round((end - start) / DAY) };
}

export const txsIn = (txs, start, end) => txs.filter(t => t.ts >= start.getTime() && t.ts < end.getTime());
const sum = (arr) => arr.reduce((a, t) => a + t.amount, 0);

// ---------- 요약 ----------
export function summarize(state, now = new Date()) {
  const { startDay } = state.settings;
  const p = periodOf(now, startDay);
  const list = txsIn(state.txs, p.start, p.end);
  const today0 = startOfDay(now);
  const totalBudget = state.categories.reduce((a, c) => a + (Number(c.budget) || 0), 0);
  const spent = sum(list);
  const spentToday = sum(list.filter(t => t.ts >= today0.getTime()));
  const spentBeforeToday = spent - spentToday;

  // 고정지출(구독·관리비 등)은 하루 예산 계산에서 분리: 이미 정해진 돈이므로
  const fixedSpent = sum(list.filter(t => t.fixed));
  const fixedToday = sum(list.filter(t => t.fixed && t.ts >= today0.getTime()));

  const elapsedDays = Math.round((today0 - p.start) / DAY); // 오늘 이전까지 지난 날 수
  const remainingDays = p.days - elapsedDays; // 오늘 포함
  const dailyBudget = Math.max(0, Math.floor((totalBudget - spentBeforeToday) / remainingDays));
  const variableToday = spentToday - fixedToday;
  const todayLeft = dailyBudget - variableToday;

  // 페이스: 기간 진행률 대비 사용률
  const timeRatio = (elapsedDays + 1) / p.days;
  const spentRatio = totalBudget ? spent / totalBudget : 0;

  const byCat = Object.fromEntries(state.categories.map(c => [c.id, 0]));
  for (const t of list) byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount;
  const categories = state.categories.map(c => {
    const s = byCat[c.id] || 0;
    const ratio = c.budget > 0 ? s / c.budget : (s > 0 ? Infinity : 0);
    return { ...c, spent: s, remaining: (c.budget || 0) - s, ratio, level: levelOf(ratio) };
  });

  return {
    period: p, list, totalBudget, spent, spentToday, fixedSpent,
    remaining: totalBudget - spent, remainingDays, elapsedDays,
    dailyBudget, todayLeft, timeRatio, spentRatio,
    level: levelOf(spentRatio), categories,
  };
}

/** 0: 여유, 1: 주의(80%+), 2: 초과(100%+) */
export function levelOf(ratio) {
  if (ratio >= 1) return 2;
  if (ratio >= 0.8) return 1;
  return 0;
}

/** 새 지출을 반영하기 전/후를 비교해 경고 단계가 올라간 카테고리 목록 */
export function crossedWarnings(before, after) {
  const prev = Object.fromEntries(before.categories.map(c => [c.id, c.level]));
  const out = after.categories
    .filter(c => c.level > (prev[c.id] ?? 0))
    .map(c => ({ kind: 'category', ...c }));
  if (after.level > before.level) out.unshift({ kind: 'total', name: '이번 달 전체', emoji: '💰', level: after.level, ratio: after.spentRatio, remaining: after.remaining });
  return out;
}

// ---------- 무지출 ----------
/** 고정지출은 무지출 판정에서 제외 */
export function spendByDay(txs) {
  const m = new Map();
  for (const t of txs) {
    if (t.fixed) continue;
    const k = dayKey(t.ts);
    m.set(k, (m.get(k) || 0) + t.amount);
  }
  return m;
}

export function noSpendStats(state, now = new Date()) {
  const p = periodOf(now, state.settings.startDay);
  const byDay = spendByDay(state.txs);
  const today0 = startOfDay(now);
  // 기록을 시작하기 전 날짜는 무지출로 치지 않는다
  const first = state.txs.length ? Math.min(...state.txs.map(t => t.ts)) : now.getTime();
  const firstDay = startOfDay(new Date(first));
  const days = [];
  for (let d = new Date(p.start); d < p.end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const k = dayKey(d);
    const future = d > today0;
    const isToday = d.getTime() === today0.getTime();
    days.push({ date: d, key: k, amount: byDay.get(k) || 0, future, isToday, beforeStart: d < firstDay });
  }
  // 오늘은 아직 끝나지 않았으므로 지난 날만 센다
  const noSpendDays = days.filter(d => !d.future && !d.isToday && !d.beforeStart && d.amount === 0).length;
  const todayClean = !byDay.get(dayKey(today0));

  // 연속 무지출: 어제부터 거꾸로 센다
  let streak = 0;
  for (let d = new Date(today0.getFullYear(), today0.getMonth(), today0.getDate() - 1); d >= firstDay; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)) {
    if (byDay.get(dayKey(d))) break;
    streak++;
  }
  let best = 0, run = 0;
  for (let d = new Date(firstDay); d < today0; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (byDay.get(dayKey(d))) run = 0; else best = Math.max(best, ++run);
  }
  return { days, noSpendDays, todayClean, streak, best: Math.max(best, streak), goal: state.settings.noSpendGoal };
}

/** 최근 n개 기간의 지출 합계 (오래된 것 → 최근) */
export function periodHistory(state, now = new Date(), n = 6) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = periodOf(now, state.settings.startDay, -i);
    const list = txsIn(state.txs, p.start, p.end);
    out.push({ ...p, spent: sum(list), impulse: sum(list.filter(t => t.impulse)), count: list.length });
  }
  return out;
}

// ---------- 가져오기 ----------
/** 이미 저장된 내역과 같은 결제인지 (같은 금액, 같은 분, 같은 가맹점) */
export function isDuplicate(state, item) {
  const minute = Math.floor(item.ts / 60000);
  const key = normalizeMerchant(item.merchant);
  return state.txs.some(t => t.amount === item.amount && Math.floor(t.ts / 60000) === minute && normalizeMerchant(t.merchant) === key);
}

/** 취소 문자에 해당하는 기존 결제를 찾는다 (같은 금액·가맹점, 최근 것 우선) */
export function findCancelTarget(state, item) {
  const key = normalizeMerchant(item.merchant);
  const cands = state.txs
    .filter(t => t.amount === item.amount && t.ts <= item.ts + DAY)
    .sort((a, b) => b.ts - a.ts);
  return cands.find(t => normalizeMerchant(t.merchant) === key) || null;
}

export function learnMerchant(state, merchant, categoryId) {
  const key = normalizeMerchant(merchant);
  if (key && key !== '알수없음') state.merchantMap[key] = categoryId;
}
