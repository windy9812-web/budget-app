import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 데모는 GitHub Pages의 /budget-app/v2/ 에 올린다(v1은 루트에 그대로).
export default defineConfig({
  root: 'web',
  base: './',
  plugins: [react()],
  build: { outDir: '../v2', emptyOutDir: true },
  server: { host: true },
});
