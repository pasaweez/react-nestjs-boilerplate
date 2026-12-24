import { defineConfig } from 'vite-plus';

const ignore = [
  '**/dist/**',
  '**/bin/**',
  '**/gen/**',
  'packages/contracts/src/schema.ts',
  '**/test-results/**',
];
// lint scope kept equal to the ESLint config: src files only (tests and config files are not in any tsconfig)
const lintIgnore = [
  ...ignore,
  '**/test/**',
  '**/e2e/**',
  '**/*.test.ts',
  '**/*.config.ts',
  'vite.config.ts',
  'eslint.config.mjs',
];

export default defineConfig({
  run: { cache: { scripts: true } },
  fmt: {
    singleQuote: true,
    printWidth: 80,
    sortPackageJson: false,
    ignorePatterns: ignore,
  },
  lint: {
    ignorePatterns: lintIgnore,
    options: { typeAware: true, typeCheck: true },
  },
});
