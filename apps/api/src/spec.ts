// `spec:generate` writes openapi.json and asyncapi.yaml. `spec:check` (--check) fails when a
// committed file is stale. `--dir <path>` reads and writes another folder.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { Logger } from '@nestjs/common';
import { parse, stringify } from 'yaml';
import { parseConfig } from './config.ts';
import { buildSpecs } from './docs/build-specs.ts';
import { changedPaths } from './docs/diff.ts';

const { values } = parseArgs({
  options: {
    check: { type: 'boolean' },
    dir: { type: 'string', default: join(import.meta.dirname, '..') },
  },
});

// Only errors: the route log of a normal start is noise here.
Logger.overrideLogger(['error', 'fatal']);

// Fake values only: a closed port and a database path that cannot be created.
const specs = await buildSpecs(
  parseConfig({
    DATABASE_URL: 'file:/dev/null/spec.db',
    REDIS_URL: 'redis://127.0.0.1:1',
    API_URL: 'http://localhost:3000',
    WEB_URL: 'http://localhost:5173',
    MCP_URL: 'http://localhost:3001/mcp',
    AUTH_SECRET: 'spec-generation-only-not-a-secret-000',
    EVENTS_URL: 'http://127.0.0.1:1',
    INTERNAL_TOKEN: 'spec-generation-only-not-a-token-000',
    OIDC_ISSUER: 'http://127.0.0.1:1',
    OIDC_CLIENT_ID: 'spec',
    OIDC_CLIENT_SECRET: 'spec',
  }),
);

let stale = false;
for (const [name, document] of Object.entries(specs)) {
  const file = join(values.dir, name);
  const yaml = name.endsWith('.yaml');
  if (!values.check) {
    writeFileSync(
      file,
      yaml ? stringify(document) : `${JSON.stringify(document, null, 2)}\n`,
    );
    continue;
  }
  const committed: unknown = parse(readFileSync(file, 'utf8')); // YAML reads JSON too
  const changed = changedPaths(committed, document);
  if (!changed.length) continue;
  stale = true;
  console.error(`${name} is stale. Run spec:generate. Changed paths:`);
  for (const path of changed) console.error(`  ${path}`);
}
process.exitCode = stale ? 1 : 0;
