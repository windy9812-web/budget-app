import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './ui/styles.css';
import { App } from './app/App';
import { startUpdateCheck } from './app/update';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
startUpdateCheck();
