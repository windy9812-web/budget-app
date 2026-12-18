import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 데모는 GitHub Pages의 /budget-app/v2/ 에 올린다(v1은 루트에 그대로).
const BUILD = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

export default defineConfig({
  root: 'web',
  define: { __BUILD__: JSON.stringify(BUILD) },
  base: './',
  plugins: [
    react(),
    // 배포 버전 확인용 파일: 앱이 열릴 때 이 파일을 캐시 없이 읽어 새 버전이면 새로고침한다(src/app/update.ts)
    { name: 'version-json', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) }); } },
  ],
  build: { outDir: '../v2', emptyOutDir: true },
  server: { host: true },
});
