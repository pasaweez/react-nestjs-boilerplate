import tseslint from 'typescript-eslint';
export default tseslint.config(
  { files: ['src/**/*.ts'], extends: [tseslint.configs.base], rules: { '@typescript-eslint/consistent-type-imports': 'error', '@typescript-eslint/no-extraneous-class': 'error' } },
  { languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } } },
);
