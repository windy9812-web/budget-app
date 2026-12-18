import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import type { LearnedRule } from '../domain/classify/merchant-rules';
import { normalizeMerchant } from '../domain/classify/merchant-rules';
import { pruneHistory } from '../domain/analysis';
import { budgetMonthOf } from '../domain/period';
import type { Category } from '../domain/sms/types';
import { kstDate, kstEpoch } from '../domain/time';
import { buildDemoHistory, buildDemoTxs, demoAssets, demoCaps, type AppTx } from '../data/demo';
import type { BudgetCap } from '../domain/summary';

/** 직접 입력: 급여(나/배우자)·상여금·대출 이자·세금. date는 'YYYY-MM-DD'. */
export type Entry =
  | { type: 'salary'; who: 'me' | 'spouse'; amount: number; date: string }
  | { type: 'bonus'; amount: number; date: string; memo?: string }
  | { type: 'interest'; loanId: string; amount: number; date: string }
  | { type: 'tax'; l2: string; amount: number; date: string; memo?: string };

export type AppState = {
  today: string;
  txs: AppTx[];
  caps: BudgetCap[];
  learned: LearnedRule[];
  classify: (id: string, c: Category) => void;
  ignore: (id: string) => void;
  addEntry: (e: Entry) => void;
  /** 상한 변경 이력(언제·어느 예산 월부터·얼마에서 얼마로). */
  capHistory: CapChange[];
  setCaps: (updates: { l2: string; cap: number }[]) => void;
  /** 학습한 가맹점 규칙 삭제(이미 분류된 거래는 바꾸지 않는다). */
  removeLearned: (match: string) => void;
  /** 마이너스통장 현재 잔액(원, 음수 = 빌려 쓰는 중). 사용자가 직접 입력한다. */
  minusBalance: number;
  minusHistory: { date: string; from: number; to: number }[];
  setMinusBalance: (balance: number, date: string) => void;
  /** 대출 상환(사용자 입력). 대출 잔액 = 기준 잔액 − Σ상환. */
  repayments: Repayment[];
  addRepayment: (r: Repayment) => void;
};

export type Repayment = { loanId: string; amount: number; date: string };

/** 상환을 반영한 대출 잔액. */
export function loanBalance(loanId: string, repayments: Repayment[]): number {
  const l = demoAssets.loans.find((x) => x.id === loanId);
  if (!l) return 0;
  return l.balance - repayments.filter((r) => r.loanId === loanId).reduce((s, r) => s + r.amount, 0);
}

export type CapChange = { date: string; month: string; l2: string; from: number; to: number };

let entrySeq = 0;
function entryToTx(e: Entry): AppTx {
  const [y, m, d] = e.date.split('-').map(Number) as [number, number, number];
  const base = {
    id: `entry-${Date.now()}-${entrySeq++}`, kind: 'manual' as const, source: 'manual' as const, amount: e.amount,
    status: 'confirmed' as const, occurredAt: kstEpoch(y, m, d, 12), timeSource: 'received' as const,
  };
  switch (e.type) {
    case 'salary': return { ...base, direction: 'in', inCategory: e.who === 'me' ? '월급-나' : '월급-남편' };
    case 'bonus': return { ...base, direction: 'in', inCategory: '성과급', memo: e.memo };
    case 'interest': return { ...base, direction: 'out', l1: '고정비', l2: '대출이자', loanId: e.loanId };
    case 'tax': return { ...base, direction: 'out', l1: '세금', l2: e.l2, memo: e.memo };
  }
}

/** 데모 상태. 실제 앱에서는 기기 DB 어댑터(src/data/adapter)로 교체한다. 5년보다 오래된 기록은 정리한다. */
export function createAppStore(today: string) {
  return createStore<AppState>()((set) => ({
    today,
    txs: pruneHistory([...buildDemoTxs(today), ...buildDemoHistory(today)], today),
    caps: demoCaps,
    learned: [],
    capHistory: [],
    minusBalance: demoAssets.minus.balance,
    minusHistory: [],
    repayments: [],
    addRepayment: (r) => set((s) => {
      if (!Number.isInteger(r.amount) || r.amount <= 0) throw new Error('상환 금액은 1원 이상 정수');
      if (r.amount > loanBalance(r.loanId, s.repayments)) throw new Error('남은 잔액보다 많이 갚을 수 없어요');
      return { repayments: [r, ...s.repayments] };
    }),
    setMinusBalance: (balance, date) => {
      if (!Number.isInteger(balance)) throw new Error('잔액은 원 단위 정수');
      if (balance < -demoAssets.minus.limit) throw new Error(`한도(-${demoAssets.minus.limit.toLocaleString('ko-KR')}원)보다 낮을 수 없어요`);
      set((s) => ({ minusBalance: balance, minusHistory: [{ date, from: s.minusBalance, to: balance }, ...s.minusHistory] }));
    },
    removeLearned: (match) => set((s) => ({ learned: s.learned.filter((r) => r.match !== match) })),
    setCaps: (updates) => set((s) => {
      const month = budgetMonthOf(s.today).key;
      const changes: CapChange[] = [];
      const caps = s.caps.map((c) => {
        const u = updates.find((x) => x.l2 === c.l2);
        if (!u || u.cap === c.cap) return c;
        changes.push({ date: s.today, month, l2: c.l2, from: c.cap, to: u.cap });
        return { ...c, cap: u.cap };
      });
      return { caps, capHistory: [...changes, ...s.capHistory] };
    }),
    classify: (id, c) => set((s) => {
      const target = s.txs.find((t) => t.id === id);
      if (!target) return s;
      const key = target.merchant ? normalizeMerchant(target.merchant) : undefined;
      const txs = s.txs.map((t) => {
        const sameMerchant = key && t.status === 'needs_review' && t.merchant && normalizeMerchant(t.merchant) === key;
        return t.id === id || sameMerchant ? { ...t, ...c, status: 'confirmed' as const } : t;
      });
      const learned = target.merchant
        ? [...s.learned.filter((r) => r.match !== target.merchant), { match: target.merchant, ...c }]
        : s.learned;
      return { txs, learned };
    }),
    ignore: (id) => set((s) => ({ txs: s.txs.map((t) => (t.id === id ? { ...t, status: 'ignored' as const } : t)) })),
    addEntry: (e) => set((s) => {
      let txs = s.txs;
      if (e.type === 'interest') {
        // 같은 대출의 같은 예산 월 이자는 하나만
        const key = budgetMonthOf(e.date).key;
        txs = txs.filter((t) => !(t.loanId === e.loanId && t.l2 === '대출이자' && budgetMonthOf(kstDate(t.occurredAt)).key === key));
      }
      return { txs: [entryToTx(e), ...txs].sort((a, b) => b.occurredAt - a.occurredAt) };
    }),
  }));
}

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : undefined;
const todayParam = params?.get('today');
const kstToday = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
export const appStore = createAppStore(todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam) ? todayParam : kstToday);
export const useApp = <T,>(sel: (s: AppState) => T) => useStore(appStore, sel);
