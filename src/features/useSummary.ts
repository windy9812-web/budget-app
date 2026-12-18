import { useMemo } from 'react';
import { budgetMonthOf } from '../domain/period';
import { summarizeBudget } from '../domain/summary';
import { useApp } from '../state/store';

export function useSummary() {
  const today = useApp((s) => s.today);
  const txs = useApp((s) => s.txs);
  const caps = useApp((s) => s.caps);
  return useMemo(() => summarizeBudget({ txs, caps, period: budgetMonthOf(today), today }), [txs, caps, today]);
}
