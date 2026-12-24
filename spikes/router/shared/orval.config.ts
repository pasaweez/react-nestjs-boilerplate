import { defineConfig } from 'orval';
export default defineConfig({
  api: {
    input: './spec/openapi.yaml',
    output: {
      client: 'react-query',
      httpClient: 'fetch',
      mode: 'single',
      target: './src/api/gen.ts',
      override: { query: { version: 5 }, mutator: { path: './src/api/fetcher.ts', name: 'customFetch' } },
    },
  },
});
