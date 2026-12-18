import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import type { LearnedRule } from '../domain/classify/merchant-rules';
import { normalizeMerchant } from '../domain/classify/merchant-rules';
import type { Category } from '../domain/sms/types';
import { buildDemoTxs, demoCaps, type AppTx } from '../data/demo';
import type { BudgetCap } from '../domain/summary';

export type AppState = {
  today: string;
  txs: AppTx[];
  caps: BudgetCap[];
  learned: LearnedRule[];
  classify: (id: string, c: Category) => void;
  ignore: (id: string) => void;
};

/** 데모 상태. 실제 앱에서는 기기 DB 어댑터(src/data/adapter)로 교체한다. */
export function createAppStore(today: string) {
  return createStore<AppState>()((set) => ({
    today,
    txs: buildDemoTxs(today),
    caps: demoCaps,
    learned: [],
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
  }));
}

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : undefined;
const todayParam = params?.get('today');
const kstToday = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
export const appStore = createAppStore(todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam) ? todayParam : kstToday);
export const useApp = <T,>(sel: (s: AppState) => T) => useStore(appStore, sel);
