import { lingui } from '@lingui/vite-plugin';
import { defineConfig } from 'vitest/config';

// e2e/ belongs to Playwright.
export default defineConfig({
  plugins: [lingui({ macroTransform: true })],
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test-setup.ts'],
    // Node has no `location`, which an empty value needs.
    env: { VITE_API_URL: 'http://localhost:3000' },
  },
});
