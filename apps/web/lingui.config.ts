import { defineConfig } from '@lingui/cli';
import { formatter } from '@lingui/format-po';

export default defineConfig({
  sourceLocale: 'en',
  locales: ['en', 'th'],
  catalogs: [
    {
      path: '<rootDir>/src/locales/{locale}',
      include: ['src'],
      exclude: ['src/api/gen/**', 'src/routeTree.gen.ts', '**/*.test.ts'],
    },
  ],
  // Line numbers change on unrelated edits and cause merge conflicts.
  format: formatter({ lineNumbers: false }),
});
