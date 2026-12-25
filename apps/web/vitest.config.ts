import { lingui } from '@lingui/vite-plugin';
import { defineConfig } from 'vitest/config';

// e2e/ belongs to Playwright.
export default defineConfig({
  plugins: [lingui({ macroTransform: true })],
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test-setup.ts'],
  },
});
