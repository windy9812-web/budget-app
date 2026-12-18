import { useMemo } from 'react';
import { capStats, monthKeys, monthlySeries } from '../domain/analysis';
import { budgetMonthOf } from '../domain/period';
import { useApp } from '../state/store';

/** 끝난 최근 12개 예산 월 기준 항목별 통계(예산·상한 탭 공용). */
export function useCapStats() {
  const today = useApp((s) => s.today);
  const txs = useApp((s) => s.txs);
  const caps = useApp((s) => s.caps);
  return useMemo(() => {
    const lastDone = monthKeys(budgetMonthOf(today).key, 2)[0]!;
    return capStats(monthlySeries(txs, monthKeys(lastDone, 12)), caps.map((c) => c.l2));
  }, [txs, caps, today]);
}
