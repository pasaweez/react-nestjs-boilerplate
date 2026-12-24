import { defineConfig } from '@playwright/test';
import { COMPOSE, WEB } from './e2e/env.ts';

export default defineConfig({
  testDir: './e2e',
  // One api, one database: tests use their own accounts and run one at a time.
  workers: 1,
  // A TOTP test may wait for the next 30 s period.
  timeout: 90_000,
  globalSetup: COMPOSE ? './e2e/compose-setup.ts' : './e2e/setup.ts',
  use: { baseURL: WEB },
});
