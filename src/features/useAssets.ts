import { useMemo } from 'react';
import { assetsView } from '../domain/assets-view';
import { demoAssets } from '../data/demo';
import { useApp } from '../state/store';

export function useAssets() {
  const today = useApp((s) => s.today);
  const balance = useApp((s) => s.minusBalance);
  return useMemo(() => assetsView({ ...demoAssets, minus: { ...demoAssets.minus, balance } }, today), [today, balance]);
}
