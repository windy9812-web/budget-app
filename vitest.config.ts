import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['src/**/*.test.ts'], globals: true }, define: { __BUILD__: JSON.stringify('test') } });
