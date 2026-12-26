import { defineConfig } from '@playwright/test';
import { APP, COMPOSE } from './e2e/env.ts';

export default defineConfig({
  testDir: './e2e',
  // One api, one database: tests use their own accounts and run one at a time.
  workers: 1,
  // A TOTP test may wait for the next 30 s period.
  timeout: 90_000,
  globalSetup: COMPOSE ? './e2e/compose-setup.ts' : './e2e/setup.ts',
  // The language of the browser. e2e/language.spec.ts sets Thai.
  use: { baseURL: `${APP}/`, locale: 'en-US' },
});
