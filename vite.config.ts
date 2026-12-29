import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 相对路径，便于部署到任意子目录
  base: './',
  plugins: [react()],
  test: {
    testTimeout: 15_000,
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    coverage: {
      include: ['src/{core,sim,bots}/**/*.ts'],
      exclude: ['**/*.test.ts', 'src/sim/testing.ts'],
      thresholds: { lines: 90 },
    },
  },
});
