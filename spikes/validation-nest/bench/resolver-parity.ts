// Run the frontend resolver (what react-hook-form calls) on the 28 cases; compare its error paths to the API (variant B) error paths.
import { zodResolver } from '@hookform/resolvers/zod';
import { writeFileSync } from 'node:fs';
import { WatchAreaInput } from '../packages/contracts/src/index.js';
import { buildApp } from '../src/server.js';
import { cases } from './cases.js';

const flatten = (e: any, p = ''): string[] => Object.entries(e ?? {}).flatMap(([k, v]: [string, any]) => v?.message !== undefined || v?.type ? [p ? `${p}.${k}` : k] : flatten(v, p ? `${p}.${k}` : k));
const resolver = zodResolver(WatchAreaInput);
const app = await buildApp('b'); await app.init(); const f = app.getHttpAdapter().getInstance(); await f.ready();
let same = 0, n = 0; const diffs: string[] = [];
for (const [name, body, exp] of cases) {
  if (body === null) continue; // react-hook-form always passes an object
  n++;
  const r: any = await resolver(body, {}, { fields: {}, shouldUseNativeValidation: false } as any);
  const front = r.errors && Object.keys(r.errors).length ? flatten(r.errors).sort() : [];
  const res = await f.inject({ url: '/areas', method: 'POST', payload: JSON.stringify(body), headers: { authorization: 'Bearer demo', 'content-type': 'application/json' } });
  const api = res.statusCode === 400 ? [...new Set<string>(JSON.parse(res.body).errors.flatMap((e: any) => e.code === 'unrecognized_keys' ? e.keys.map((k: string) => [...e.path, k].join('.')) : [e.path.join('.')]))].sort() : [];
  // react-hook-form maps array index paths to nested keys: tags.1 -> tags[1]? compare on dotted form
  const ok = JSON.stringify(front) === JSON.stringify(api);
  if (ok) same++; else diffs.push(`${name}: front=${JSON.stringify(front)} api=${JSON.stringify(api)}`);
}
console.log(`front-end resolver vs API verdict and error paths identical: ${same}/${n}`); console.log(diffs.join('\n'));
writeFileSync('results/resolver-parity.json', JSON.stringify({ same, n, diffs }, null, 2));
await app.close();
