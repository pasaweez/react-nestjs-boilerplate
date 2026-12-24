import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const p = (s: string) => fileURLToPath(new URL(s, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@rnb/db': p('./packages/db/src/index.ts'),
      '@rnb/contracts': p('./packages/contracts/src/index.ts'),
    },
  },
  test: { include: ['apps/**/*.test.ts', 'packages/**/*.test.ts'] },
});
