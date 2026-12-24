// tinybench, INDICATIVE ONLY (ops/s on a loaded shared Mac). Valid payload, then a payload with 2 errors.
import { Bench } from 'tinybench';
import * as v from 'valibot';
import fs from 'node:fs';
import { valid, cases } from '../cases.mjs';
import { zWatch, vWatch, tbWatch, Value, cvValidate } from './schemas.ts';
import Compile from 'typebox/compile';

const bad = (cases as any[]).find((c) => c[0].startsWith('two errors'))[1];
const tbCompiled = Compile(tbWatch);
const R = (t: any) => t.result as any;
const res: any = { note: 'indicative only; machine was shared with other agents', load: '', rows: [] };
for (const [label, payload] of [['valid', valid], ['2 errors', bad]] as const) {
  const b = new Bench({ time: 1000, warmupTime: 300, warmupIterations: 50 });
  b.add('zod 4', () => zWatch.safeParse(payload))
    .add('valibot', () => v.safeParse(vWatch, payload))
    .add('typebox Value.Check', () => Value.Check(tbWatch, payload))
    .add('typebox Compile.Check', () => tbCompiled.Check(payload))
    .add('class-validator (+class-transformer)', () => cvValidate(payload));
  await b.run();
  for (const t of b.tasks) res.rows.push({ payload: label, name: t.name, opsPerSec: Math.round(R(t).throughput.mean), p50_us: +(R(t).latency.p50 * 1000).toFixed(1), p99_us: +(R(t).latency.p99 * 1000).toFixed(1), rme: +R(t).latency.rme.toFixed(1) });
}
fs.writeFileSync(new URL('../results/bench-ts.json', import.meta.url), JSON.stringify(res, null, 1));
console.table(res.rows);
