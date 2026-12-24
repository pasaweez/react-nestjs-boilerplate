/**
 * `pnpm --filter api spec:generate` (writes) and `spec:check` (compares, exit 1 + changed paths).
 * Runs with SPEC_ENV: no Redis, no SQLite file, no events. Never calls app.init().
 *
 * Outputs (committed):
 *   apps/api/openapi.json   paths from the Nest scan (internal excluded) + `webhooks` from the event catalog
 *   apps/api/asyncapi.yaml  generated from `socketEvents` (core + examples), so it shrinks with K7
 */
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { openApiWebhooks, socketEvents } from '@repo/schemas';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';

export function documentConfig() {
  return new DocumentBuilder()
    .setOpenAPIVersion('3.1.0')
    .setTitle('api')
    .setVersion('1')
    .setContact('maintainers', 'https://example.com', 'maintainers@example.com')
    .addServer('http://localhost:3000')
    .addCookieAuth('better-auth.session_token', { type: 'apiKey', in: 'cookie' }, 'session')
    .addSecurityRequirements('session') // default: private. `@Public()` writes `security: []` on its operation.
    .build();
}

/** Pure over the app's route metadata. Used by spec.ts and by the K5 "Spec is complete" test. */
export async function generateOpenApi(): Promise<object> {
  const app = await buildApp(loadConfig('spec'));
  // P3 way A: `webhooks` passed in the config; no @ApiWebhook (it registers a live route).
  const doc = SwaggerModule.createDocument(app, { ...documentConfig(), webhooks: openApiWebhooks() } as never, {
    // Internal controllers carry @ApiExcludeController(); `include` would be a second list to sync.
    operationIdFactory: (controller, method) => `${controller.replace(/Controller$/, '')}_${method}`,
  });
  await app.close();
  return doc;
}

/**
 * AsyncAPI 3 from the socket event catalog:
 *   channels: { 'user/{userId}': { messages: { [event]: { payload: z.toJSONSchema(schema) } } } }
 *   operations: one `receive` per event. Empty `channels` and `operations` when core only.
 */
export function generateAsyncApi(): object {
  void socketEvents;
  throw new Error('not implemented');
}

/**
 * main(argv):
 *   const files = { 'openapi.json': stableJson(await generateOpenApi()), 'asyncapi.yaml': stableYaml(generateAsyncApi()) }
 *   if (argv.includes('--check')): for each file, diff JSON paths against the committed file;
 *     print `changed: <json pointer>` per difference; exit 1 if any (SPEC K5 "Spec drift fails CI")
 *   else write both files.
 */
export async function main(_argv: string[]): Promise<number> {
  throw new Error('not implemented');
}
