import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './mongo.ts',
    testTimeout: 30_000,
    // The files share one database and one Redis: a worker must not see another file's rows.
    fileParallelism: false,
  },
});
