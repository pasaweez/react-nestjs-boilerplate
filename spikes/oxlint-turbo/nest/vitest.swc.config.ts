import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';
export default defineConfig({
  test: { include: ['test/**/*.test.ts'] },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
