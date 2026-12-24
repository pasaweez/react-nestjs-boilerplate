import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { environment: 'jsdom', include: ['test/**/*.test.tsx', 'test/**/*.test.ts'], globalSetup: ['test/server-setup.ts'], testTimeout: 20000 } });
