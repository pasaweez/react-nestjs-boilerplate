import { apiReference } from '@scalar/nestjs-api-reference';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import openapi from '../openapi.json' with { type: 'json' };

/** Bootstrap only. Serves the COMMITTED openapi.json at /docs (Scalar), so docs equal what CI checked. */
async function main() {
  const config = loadConfig('serve');
  const app = await buildApp(config);
  app.use('/docs', apiReference({ content: openapi }));
  app.enableShutdownHooks();
  await app.listen({ port: config.API_PORT, host: '0.0.0.0' });
}

void main();
