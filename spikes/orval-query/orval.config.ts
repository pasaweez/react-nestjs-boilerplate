import { defineConfig } from 'orval';
const input = './openapi/openapi.json';
export default defineConfig({
  single: { input, output: { client: 'react-query', mode: 'single', target: './gen/single/api.ts', httpClient: 'fetch', override: { mutator: undefined } } },
  tags: { input, output: { client: 'react-query', mode: 'tags-split', target: './gen/tags/endpoints', schemas: './gen/tags/model', httpClient: 'fetch', baseUrl: { getBaseUrlFromSpecification: true } } },
  zod: { input, output: { client: 'zod', mode: 'tags-split', target: './gen/zod/endpoints', fileExtension: '.zod.ts', override: { zod: { strict: { body: true } } } } },
});
