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
    // the 32 rules of ESLint recommended + recommendedTypeChecked that Oxlint has but does not enable by default
    rules: {
      'typescript/ban-ts-comment': 'error',
      'no-array-constructor': 'error',
      'typescript/no-empty-object-type': 'error',
      'typescript/no-explicit-any': 'error',
      'typescript/no-misused-promises': 'error',
      'typescript/no-namespace': 'error',
      'typescript/no-require-imports': 'error',
      'typescript/no-unnecessary-type-assertion': 'error',
      'typescript/no-unnecessary-type-constraint': 'error',
      'typescript/no-unsafe-argument': 'error',
      'typescript/no-unsafe-assignment': 'error',
      'typescript/no-unsafe-call': 'error',
      'typescript/no-unsafe-enum-comparison': 'error',
      'typescript/no-unsafe-function-type': 'error',
      'typescript/no-unsafe-member-access': 'error',
      'typescript/no-unsafe-return': 'error',
      'typescript/only-throw-error': 'error',
      'typescript/prefer-promise-reject-errors': 'error',
      'typescript/require-await': 'error',
      'typescript/restrict-plus-operands': 'error',
      'no-case-declarations': 'error',
      'no-empty': 'error',
      'no-fallthrough': 'error',
      'no-prototype-builtins': 'error',
      'no-regex-spaces': 'error',
      'no-unexpected-multiline': 'error',
      'no-useless-assignment': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'prefer-rest-params': 'error',
      'prefer-spread': 'error',
      'preserve-caught-error': 'error',
    },
  },
});
