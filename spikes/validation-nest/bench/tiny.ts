// Validation-only throughput (what the pipe does per request), tinybench. Run: node dist/bench/tiny.js
import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { Bench } from 'tinybench';
import { StandardSchemaValidationPipe, ValidationPipe } from '@nestjs/common';
import { ZodValidationPipe } from 'nestjs-zod';
import { WatchAreaDto as ADto } from '../src/a/dto.js';
import { WatchAreaDto as BDto } from '../src/b/app.js';
import { WatchAreaInput } from '../packages/contracts/src/index.js';
import { cases } from './cases.js';

const valid = cases[0]![1], invalid = cases.find((c) => c[0].startsWith('two errors'))![1];
const aPipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
const bPipe = new ZodValidationPipe();
const nPipe = new StandardSchemaValidationPipe();
const meta = (metatype: any) => ({ type: 'body' as const, metatype });
const runs: any[] = [];
for (let i = 0; i < 3; i++) {
  const bench = new Bench({ time: 1500, warmupTime: 500 });
  const swallow = (f: () => any) => async () => { try { await f(); } catch { /* 400 */ } };
  bench.add('A ValidationPipe valid', swallow(() => aPipe.transform(valid, meta(ADto))))
    .add('A ValidationPipe invalid', swallow(() => aPipe.transform(invalid, meta(ADto))))
    .add('B ZodValidationPipe valid', swallow(() => bPipe.transform(valid, meta(BDto))))
    .add('B ZodValidationPipe invalid', swallow(() => bPipe.transform(invalid, meta(BDto))))
    .add('N StandardSchemaValidationPipe valid', swallow(() => nPipe.transform(valid, { type: 'body', schema: WatchAreaInput } as any)))
    .add('N StandardSchemaValidationPipe invalid', swallow(() => nPipe.transform(invalid, { type: 'body', schema: WatchAreaInput } as any)))
    .add('B raw zod safeParse valid', () => { WatchAreaInput.safeParse(valid); })
    .add('B raw zod safeParse invalid', () => { WatchAreaInput.safeParse(invalid); });
  await bench.run();
  runs.push(Object.fromEntries(bench.tasks.map((t) => [t.name, Math.round((t.result as any).throughput.mean)])));
  console.log(i, JSON.stringify(runs[i]));
}
writeFileSync('results/tinybench.json', JSON.stringify({ loadavg: os.loadavg(), runs }, null, 2));
