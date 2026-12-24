import { writeFileSync } from 'node:fs';
import { buildApp, buildDoc, Variant } from '../src/server.js';
for (const v of ['a', 'b', 'n'] as Variant[]) {
  const app = await buildApp(v); await app.init();
  writeFileSync(`openapi/openapi-${v}.json`, JSON.stringify(buildDoc(app, v), null, 2));
  await app.close();
}
