import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import type { LearnedRule } from '../domain/classify/merchant-rules';
import { normalizeMerchant } from '../domain/classify/merchant-rules';
import { pruneHistory } from '../domain/analysis';
import { budgetMonthOf } from '../domain/period';
import type { Category } from '../domain/sms/types';
import { kstDate, kstEpoch } from '../domain/time';
import { buildDemoHistory, buildDemoTxs, defaultCaps, demoAssets, demoCaps, demoProfile, type AppTx } from '../data/demo';
import { loanBalanceOf, openingDebtOf, type Profile } from '../domain/profile';
import type { Backup, ImportParts } from '../data/backup';
import type { BudgetCap } from '../domain/summary';
import type { SmsSettings } from '../domain/sms-settings';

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
  /** 확정·무시된 거래의 분류 고치기. all = 같은 가맹점(은행은 상대방) 거래 전부 + 가맹점이면 학습. */
  reclassify: (id: string, c: Category | 'ignore', all: boolean) => void;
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
  /** 내 정보(첫 실행 설정). 데모면 mode 'demo'. */
  profile: Profile;
  /** 시작 화면(내 정보로 시작 / 데모 둘러보기)을 지났는지. */
  onboarded: boolean;
  /** 내 정보로 시작: 데모 기록을 모두 비우고 입력한 값으로 시작한다. */
  startReal: (profile: Profile, minusBalance: number) => void;
  startDemo: () => void;
  /** 내 정보 수정: 기록은 그대로 두고 기준 부채(대출 부분)만 다시 계산한다. */
  updateProfile: (profile: Profile) => void;
  /** 백업 파일 가져오기. 데모 상태였다면 데모 기록을 먼저 비운다. 고른 부분만 바꾼다. */
  importBackup: (b: Backup, parts: ImportParts) => void;
  /** 문자 자동 분류용 개인 설정(공과금통장 끝자리·아이 이름·본인 이름 등). 없으면 자동 읽기를 하지 않는다. */
  smsSettings: SmsSettings | null;
  setSmsSettings: (s: SmsSettings) => void;
  /** 폰 문자를 마지막으로 읽은 문자 수신 시각(ms). 다음엔 이 뒤부터 읽는다. */
  smsLastReadAt: number;
  /** 폰에서 읽은 새 문자 거래를 넣는다(중복은 호출 전에 거름). */
  addSmsTxs: (added: AppTx[], readAt: number) => void;
};

export type Repayment = { loanId: string; amount: number; date: string };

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
  const store = createStore<AppState>()((set) => ({
    today,
    txs: pruneHistory([...buildDemoTxs(today), ...buildDemoHistory(today)], today),
    caps: demoCaps,
    learned: [],
    capHistory: [],
    minusBalance: demoAssets.minus.balance,
    minusHistory: [],
    repayments: [],
    profile: demoProfile,
    onboarded: false,
    smsSettings: null,
    smsLastReadAt: 0,
    setSmsSettings: (smsSettings) => set({ smsSettings }),
    addSmsTxs: (added, readAt) => set((s) => {
      const smsLastReadAt = Math.max(s.smsLastReadAt, readAt);
      if (!added.length) return { smsLastReadAt };
      const ids = new Set(s.txs.map((t) => t.id));
      const fresh = added.filter((t) => !ids.has(t.id));
      return { smsLastReadAt, txs: pruneHistory([...fresh, ...s.txs], s.today).sort((x, y) => y.occurredAt - x.occurredAt) };
    }),
    startReal: (profile, minusBalance) => set(() => ({
      profile: { ...profile, mode: 'real', openingDebt: openingDebtOf(profile.loans, minusBalance) },
      onboarded: true, txs: [], caps: defaultCaps.map((c) => ({ ...c })), learned: [], capHistory: [],
      minusBalance, minusHistory: [], repayments: [],
    })),
    startDemo: () => set({ onboarded: true }),
    updateProfile: (profile) => set((s) => {
      const minusPart = s.profile.openingDebt - s.profile.loans.reduce((x, l) => x + l.balance, 0);
      return { profile: { ...profile, openingDebt: profile.loans.reduce((x, l) => x + l.balance, 0) + Math.max(0, minusPart) } };
    }),
    importBackup: (b, parts) => set((s) => {
      const fresh = s.profile.mode === 'demo';
      const next: Partial<AppState> = fresh
        ? { onboarded: true, txs: [], learned: [], capHistory: [], minusHistory: [], repayments: [], caps: defaultCaps.map((c) => ({ ...c })), profile: { ...s.profile, mode: 'real' } }
        : {};
      if (parts.txs && b.txs) next.txs = pruneHistory([...b.txs], s.today).sort((x, y) => y.occurredAt - x.occurredAt);
      if (parts.caps && b.caps) next.caps = b.caps.map((c) => ({ ...c }));
      if (parts.profile && b.profile) {
        next.profile = { ...b.profile, mode: 'real' };
        next.onboarded = true;
        if (b.minusBalance !== undefined) next.minusBalance = b.minusBalance;
      }
      if (parts.sms && b.smsSettings) next.smsSettings = b.smsSettings;
      return next;
    }),
    addRepayment: (r) => set((s) => {
      if (!Number.isInteger(r.amount) || r.amount <= 0) throw new Error('상환 금액은 1원 이상 정수');
      if (r.amount > loanBalanceOf(s.profile, r.loanId, s.repayments)) throw new Error('남은 잔액보다 많이 갚을 수 없어요');
      return { repayments: [r, ...s.repayments] };
    }),
    setMinusBalance: (balance, date) => {
      if (!Number.isInteger(balance)) throw new Error('잔액은 원 단위 정수');
      const limit = store.getState().profile.minus.limit;
      if (balance < -limit) throw new Error(`한도(-${limit.toLocaleString('ko-KR')}원)보다 낮을 수 없어요`);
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
    reclassify: (id, c, all) => set((s) => {
      const target = s.txs.find((t) => t.id === id);
      if (!target) return s;
      const keyOf = (t: AppTx) => (t.merchant ? `m:${normalizeMerchant(t.merchant)}` : t.counterparty ? `c:${t.counterparty}` : undefined);
      const key = keyOf(target);
      const hit = (t: AppTx) => t.id === id || (all && key !== undefined && t.source === 'sms' && keyOf(t) === key && (c === 'ignore' || t.status !== 'ignored'));
      const txs = s.txs.map((t) => !hit(t) ? t
        : c === 'ignore' ? { ...t, status: 'ignored' as const }
        : { ...t, l1: c.l1, l2: c.l2, l3: c.l3, status: 'confirmed' as const });
      const learned = all && c !== 'ignore' && target.merchant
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
  return store;
}

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : undefined;
const todayParam = params?.get('today');
const kstToday = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
export const appStore = createAppStore(todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam) ? todayParam : kstToday);
export const useApp = <T,>(sel: (s: AppState) => T) => useStore(appStore, sel);
