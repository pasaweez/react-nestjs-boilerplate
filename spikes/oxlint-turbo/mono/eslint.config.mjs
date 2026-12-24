import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/bin/**',
      '**/gen/**',
      'packages/contracts/src/schema.ts',
      '**/test-results/**',
      'eslint.config.mjs',
      'vite.config.ts',
      '**/test/**',
      '**/e2e/**',
      '**/*.test.ts',
      '**/*.config.ts',
      '**/*.config.cjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
);
