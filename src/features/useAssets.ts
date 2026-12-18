import { useMemo } from 'react';
import { assetsView } from '../domain/assets-view';
import { demoAssets } from '../data/demo';
import { loanBalance, useApp } from '../state/store';

export function useAssets() {
  const today = useApp((s) => s.today);
  const balance = useApp((s) => s.minusBalance);
  const repayments = useApp((s) => s.repayments);
  return useMemo(() => assetsView({
    ...demoAssets,
    minus: { ...demoAssets.minus, balance },
    loans: demoAssets.loans.map((l) => ({ ...l, balance: loanBalance(l.id, repayments) })),
  }, today), [today, balance, repayments]);
}
