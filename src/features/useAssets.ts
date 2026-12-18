import { useMemo } from 'react';
import { assetsView } from '../domain/assets-view';
import { demoAssets } from '../data/demo';
import { useApp } from '../state/store';

export function useAssets() {
  const today = useApp((s) => s.today);
  return useMemo(() => assetsView(demoAssets, today), [today]);
}
