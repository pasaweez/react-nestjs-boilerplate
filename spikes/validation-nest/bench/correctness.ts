import { writeFileSync } from 'node:fs';
import { buildApp, Variant } from '../src/server.js';
import { cases, normPath } from './cases.js';

type Err = { path: string; code?: string };
// Extract (path, code) pairs from each variant's DEFAULT error body.
function extract(v: Variant, body: any): Err[] {
  if (v === 'b') return (body.errors ?? []).flatMap((e: any) => e.code === 'unrecognized_keys'
    ? e.keys.map((k: string) => ({ path: normPath([...e.path, k]), code: e.code })) : [{ path: normPath(e.path), code: e.code }]);
  if (v === 'n') return (body.message ?? []).map((m: string) => {
    const u = /^(?:(.*?): )?Unrecognized key: "(.*)"$/.exec(m); if (u) return { path: [u[1], u[2]].filter(Boolean).join('.').replace(/\.(\d+)/g, '[$1]') };
    const i = m.indexOf(': '); return { path: (i > 0 ? m.slice(0, i) : '').replace(/\.(\d+)/g, '[$1]') };
  });
  if (v === 'a2') return (body.errors ?? []).map((e: any) => ({ path: e.path, code: e.code }));
  // a (default): message strings only. Best-effort parse of the path from the text.
  return (body.message ?? []).map((m: string) => {
    let x = /^(.*?)\.?property (\w+) should not exist$/.exec(m);
    if (x) return { path: [x[1], x[2]].filter(Boolean).join('.') };
    x = /^each value in ([\w.]+) /.exec(m); if (x) return { path: x[1]! };
    return { path: m.split(' ')[0]! };
  });
}

const out: any = {};
for (const v of ['a', 'a2', 'b', 'n'] as Variant[]) {
  const app = await buildApp(v); await app.init(); const f = app.getHttpAdapter().getInstance(); await f.ready();
  const post = (b: any) => f.inject({ url: '/areas', method: 'POST', payload: JSON.stringify(b), headers: { authorization: 'Bearer demo', 'content-type': 'application/json' } });
  let validOk = 0, rejected = 0, pathOk = 0, codeOk = 0, total = 0; const misses: string[] = []; let example: any;
  for (const [name, body, exp] of cases) {
    const r = await post(body);
    if (exp === null) { if (r.statusCode === 201) validOk++; else misses.push(`${name}: valid rejected ${r.statusCode} ${r.body.slice(0, 120)}`); continue; }
    total++;
    if (r.statusCode === 400) rejected++; else { misses.push(`${name}: status ${r.statusCode}`); continue; }
    const b = JSON.parse(r.body); const errs = extract(v, b);
    if (name.startsWith('two errors')) example = b;
    if (exp === '') { pathOk++; if (errs.some((e) => e.code)) codeOk++; continue; } // null body: no field path exists; a 400 is the correct outcome
    if (errs.some((e) => e.path === exp)) { pathOk++; } else misses.push(`${name}: want path "${exp}", got ${JSON.stringify(errs.map((e) => e.path)).slice(0, 160)}`);
    if (errs.some((e) => e.path === exp && e.code)) codeOk++;
  }
  // query checks
  const q = async (u: string) => { const r = await f.inject({ url: u, method: 'GET' }); return { s: r.statusCode, b: JSON.parse(r.body) }; };
  const q1 = await q('/public/stations?minPm25=50&page=2'), q2 = await q('/public/stations'), q3 = await q('/public/stations?minPm25=');
  const q4 = await q('/public/stations?page=1.5'), q5 = await q('/public/stations?foo=1'), q6 = await q('/public/stations?minPm25=abc');
  out[v] = {
    validAccepted: `${validOk}/2`, invalidRejected: `${rejected}/${total}`, pathCorrect: `${pathOk}/${total}`, codeReturnedAtPath: `${codeOk}/${total}`, misses, exampleTwoErrors: example,
    query: {
      'minPm25=50&page=2': { s: q1.s, echo: q1.b.echo }, 'none': { s: q2.s, echo: q2.b.echo }, 'minPm25= (empty)': { s: q3.s, echo: q3.b.echo ?? q3.b },
      'page=1.5': { s: q4.s, body: q4.b.echo ?? q4.b }, 'foo=1 (unknown param)': { s: q5.s }, 'minPm25=abc': { s: q6.s, body: q6.b },
    },
  };
  await app.close();
}
writeFileSync('results/correctness.json', JSON.stringify(out, null, 2));
for (const [v, r] of Object.entries<any>(out)) console.log(v, r.validAccepted, 'rejected', r.invalidRejected, 'path', r.pathCorrect, 'code', r.codeReturnedAtPath, '\n  misses:', r.misses.join('\n          '));
console.log(JSON.stringify(Object.fromEntries(Object.entries<any>(out).map(([k, r]) => [k, r.query])), null, 1));
