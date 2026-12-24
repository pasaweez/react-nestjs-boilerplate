import { writeFileSync } from 'node:fs';
import { buildApp, buildDoc } from './build.js';
const app = await buildApp(); await app.init();
writeFileSync(process.argv[2] ?? 'openapi/openapi.json', JSON.stringify(buildDoc(app), null, 2));
await app.close();
