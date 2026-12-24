import { buildApp, Variant } from '../src/server.js';
import { cases } from './cases.js';
const v = process.argv[2] as Variant;
const app = await buildApp(v);
await app.init(); await app.getHttpAdapter().getInstance().ready();
const inj = (url: string, method: any = 'GET', payload?: any) => app.getHttpAdapter().getInstance().inject({ url, method, payload, headers: { authorization: 'Bearer demo', 'content-type': 'application/json' } });
for (const id of [2, 4, 7, 8, 22, 24, 25, 26, 27]) {
  const [name, body] = cases[id]!;
  const r = await inj('/areas', 'POST', JSON.stringify(body));
  console.log(`--- ${name} -> ${r.statusCode}\n${r.body}`);
}
for (const q of ['/public/stations?minPm25=50&page=2', '/public/stations', '/public/stations?page=0', '/public/stations?minPm25=abc&district=Bang%20Na', '/public/stations?foo=1']) {
  const r = await inj(q); console.log(`--- ${q} -> ${r.statusCode}\n${r.body.slice(-300)}`);
}
await app.close();
