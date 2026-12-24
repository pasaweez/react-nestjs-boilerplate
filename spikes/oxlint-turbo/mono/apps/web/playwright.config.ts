import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://127.0.0.1:56510' },
  webServer: {
    command: 'pnpm dev',
    url: 'http://127.0.0.1:56510',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
