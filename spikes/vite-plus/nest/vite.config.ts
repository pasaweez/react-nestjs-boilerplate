import { defineConfig } from 'vite-plus';
export default defineConfig({
  test: { include: ['test/**/*.test.ts'] },
  lint: {
    options: { typeAware: true, typeCheck: true },
    rules: {
      'typescript/consistent-type-imports': 'error',
      'typescript/no-extraneous-class': 'error',
      'typescript/parameter-properties': 'off',
      'no-unused-vars': 'error',
      'typescript/no-explicit-any': 'error',
    },
  },
});
