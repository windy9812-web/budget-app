import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 데모는 GitHub Pages의 /budget-app/v2/ 에 올린다(v1은 루트에 그대로).
const BUILD = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

export default defineConfig({
  root: 'web',
  define: { __BUILD__: JSON.stringify(BUILD) },
  base: './',
  plugins: [react()],
  build: { outDir: '../v2', emptyOutDir: true },
  server: { host: true },
});
