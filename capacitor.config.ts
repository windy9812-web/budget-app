import type { CapacitorConfig } from '@capacitor/cli';

/** 안드로이드 앱(APK) 설정. 웹 빌드 결과(v2/)를 앱 안에 넣는다 — 데이터는 기기 안에만. */
const config: CapacitorConfig = {
  appId: 'io.github.retireledger',
  appName: '은퇴 가계부',
  webDir: 'v2',
  android: { allowMixedContent: false },
};

export default config;
