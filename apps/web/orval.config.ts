import { defineConfig } from 'orval';

export default defineConfig({
  api: {
    input: '../api/openapi.json',
    output: {
      client: 'react-query',
      httpClient: 'fetch',
      mode: 'single',
      target: './src/api/gen/api.ts',
      clean: true,
      override: {
        mutator: { path: './src/api/mutator.ts', name: 'apiFetch' },
        // Hooks return the body. The mutator throws on any other status.
        fetch: { includeHttpResponseReturnType: false },
      },
    },
  },
});
