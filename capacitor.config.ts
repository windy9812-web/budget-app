import type { CapacitorConfig } from '@capacitor/cli';

/** 안드로이드 앱(APK) 설정. 웹 빌드 결과(v2/)를 앱 안에 넣는다 — 데이터는 기기 안에만. */
const config: CapacitorConfig = {
  appId: 'io.github.retireledger',
  appName: '은퇴 가계부',
  webDir: 'v2',
  backgroundColor: '#f5f6f8',
  // 안드로이드 15+ 전체 화면(edge-to-edge)에서 앱이 상단 상태 표시줄(시간·배터리) 아래로 들어가지 않게 여백을 둔다
  android: { allowMixedContent: false, adjustMarginsForEdgeToEdge: 'force' },
};

export default config;
