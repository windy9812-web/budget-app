import { ChartColumn, House, Settings as SettingsIcon, Inbox as InboxIcon, Target, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/store';
import { Home } from '../features/Home';
import { Budget } from '../features/Budget';
import { Inbox } from '../features/Inbox';
import { Goals } from '../features/Goals';
import { Analysis } from '../features/Analysis';
import { Settings } from '../features/Settings';
import { Setup, Welcome } from '../features/Setup';

export type Tab = 'home' | 'budget' | 'inbox' | 'analysis' | 'goals' | 'settings';
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: '홈', icon: House },
  { id: 'budget', label: '예산', icon: Wallet },
  { id: 'inbox', label: '분류', icon: InboxIcon },
  { id: 'analysis', label: '분석', icon: ChartColumn },
  { id: 'goals', label: '목표', icon: Target },
  { id: 'settings', label: '설정', icon: SettingsIcon },
];

const fromHash = (): Tab | 'setup' => {
  const h = location.hash.replace('#', '').replace(/^caps$/, 'settings').replace(/^plan$/, 'goals');
  if (h === 'setup') return 'setup';
  return (TABS.some((t) => t.id === h) ? h : 'home') as Tab;
};

export function App() {
  const [tab, setTab] = useState<Tab | 'setup'>(fromHash);
  const onboarded = useApp((s) => s.onboarded);
  const mode = useApp((s) => s.profile.mode);
  const reviewCount = useApp((s) => s.txs.filter((t) => t.status === 'needs_review').length);
  useEffect(() => {
    const on = () => setTab(fromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // 탭 막대 실제 높이(글꼴 크기·내비게이션 바에 따라 달라짐)만큼 본문 아래 여백을 둔다
    const el = navRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const set = () => document.documentElement.style.setProperty('--tabh', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab, onboarded]);
  const go = (t: Tab | 'setup') => { location.hash = t; window.scrollTo(0, 0); };

  if (tab === 'setup') {
    return <div className="app"><main><Setup key={mode} edit={mode === 'real'} onDone={() => setTab(fromHash())} /></main></div>;
  }
  if (!onboarded) return <div className="app"><main><Welcome onStart={() => go('setup')} /></main></div>;

  return (
    <div className="app">
      <main>
        {tab === 'home' && <Home go={go} />}
        {tab === 'budget' && <Budget />}
        {tab === 'inbox' && <Inbox />}
        {tab === 'analysis' && <Analysis />}
        {tab === 'goals' && <Goals />}
        {tab === 'settings' && <Settings />}
        <p className="foot">{mode === 'demo' ? '데모 · 가짜 데이터 · ' : ''}기기 밖으로 데이터를 보내지 않습니다<br />빌드 {__BUILD__}</p>
      </main>
      <nav className="tab" aria-label="화면" ref={navRef}>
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
