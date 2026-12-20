import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './ui/styles.css';
import { App } from './app/App';
import { startUpdateCheck } from './app/update';
import { initDeviceStorage } from './state/device';
import { startSmsSync } from './state/sms-device';

// 기기 저장본을 먼저 불러온 뒤 화면을 그린다(데모 → 내 데이터로 깜빡이지 않게).
void initDeviceStorage().finally(() => {
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
  startUpdateCheck();
  startSmsSync(); // 안드로이드 앱: 새 카드·은행 문자 자동 읽기
});
