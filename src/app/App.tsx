import { ChartColumn, ChartLine, House, Settings as SettingsIcon, Inbox as InboxIcon, Target, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../state/store';
import { Home } from '../features/Home';
import { Budget } from '../features/Budget';
import { Inbox } from '../features/Inbox';
import { Goals } from '../features/Goals';
import { Plan } from '../features/Plan';
import { Analysis } from '../features/Analysis';
import { Settings } from '../features/Settings';

export type Tab = 'home' | 'budget' | 'inbox' | 'analysis' | 'goals' | 'plan' | 'settings';
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: '홈', icon: House },
  { id: 'budget', label: '예산', icon: Wallet },
  { id: 'inbox', label: '분류', icon: InboxIcon },
  { id: 'analysis', label: '분석', icon: ChartColumn },
  { id: 'goals', label: '목표', icon: Target },
  { id: 'plan', label: '계획', icon: ChartLine },
  { id: 'settings', label: '설정', icon: SettingsIcon },
];

const fromHash = (): Tab => {
  const h = location.hash.replace('#', '').replace(/^caps$/, 'settings');
  return (TABS.some((t) => t.id === h) ? h : 'home') as Tab;
};

export function App() {
  const [tab, setTab] = useState<Tab>(fromHash);
  const reviewCount = useApp((s) => s.txs.filter((t) => t.status === 'needs_review').length);
  useEffect(() => {
    const on = () => setTab(fromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const go = (t: Tab) => { location.hash = t; window.scrollTo(0, 0); };

  return (
    <div className="app">
      <main>
        {tab === 'home' && <Home go={go} />}
        {tab === 'budget' && <Budget />}
        {tab === 'inbox' && <Inbox />}
        {tab === 'analysis' && <Analysis />}
        {tab === 'goals' && <Goals />}
        {tab === 'plan' && <Plan />}
        {tab === 'settings' && <Settings />}
        <p className="foot">데모 · 가짜 데이터 · 기기 밖으로 데이터를 보내지 않습니다<br />빌드 {__BUILD__}</p>
      </main>
      <nav className="tab" aria-label="화면">
        <div className="wrap">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)} aria-current={tab === id ? 'page' : undefined}>
              <Icon className="i" aria-hidden />
              {label}
              {id === 'inbox' && reviewCount > 0 && <span className="dot num" aria-label={`대기 ${reviewCount}건`}>{reviewCount}</span>}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
