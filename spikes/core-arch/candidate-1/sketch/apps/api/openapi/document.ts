// apps/api/src/openapi/{document,asyncapi,generate,check}.ts
import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { type EventDef, envelope } from '@repo/schemas';

/** Pure. z.toJSONSchema(envelope(def), {io:'output', target:'draft-2020-12'}); 3 webhook-* headers, no '<>' in text. */
export function webhooksBlock(defs: readonly EventDef[]): Record<string, unknown> {
  void envelope;
  throw new Error('not implemented');
}

/**
 * createDocument(app, { ...builder.build(), webhooks: webhooksBlock(app.get(EventCatalog).all()) })
 * Global security = session cookie/bearer; ops marked x-public get `security: []`. /internal/* filtered out.
 * Same function serves /docs (Scalar) and writes the committed file.
 */
export function createApiDocument(app: INestApplication): OpenAPIObject {
  throw new Error('not implemented');
}

/** AsyncAPI 3 from LiveCatalog; written as JSON text into asyncapi.yaml (JSON is valid YAML, no dependency). */
export function createAsyncApiDocument(app: INestApplication): object {
  throw new Error('not implemented');
}

// generate.ts: app = NestFactory.create(AppModule)  (no init, no listen) -> write both files -> process.exit(0)
//   run with --env-file=.env.example. Needs no SQLite or Redis (to verify first; see DESIGN risks).
// check.ts: generate into memory, deep-compare with committed files, print each differing JSON pointer, exit 1.
