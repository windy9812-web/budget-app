import { useMemo } from 'react';
import { assetsView } from '../domain/assets-view';
import { assetsInputOf } from '../domain/profile';
import { useApp } from '../state/store';

export function useAssets() {
  const today = useApp((s) => s.today);
  const balance = useApp((s) => s.minusBalance);
  const repayments = useApp((s) => s.repayments);
  const profile = useApp((s) => s.profile);
  return useMemo(() => assetsView(assetsInputOf(profile, balance, repayments), today), [today, balance, repayments, profile]);
}
