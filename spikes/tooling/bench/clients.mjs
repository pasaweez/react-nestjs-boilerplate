// OpenAPI client options over the same spec: generate time (5 runs), generated size, client-layer bundle gzip, wrong-field tsc check.
// Usage: node bench/clients.mjs   (run `pnpm install` in each clients/* dir first)
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, writeFileSync, statSync, appendFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const run = (d, cmd) => { const t = performance.now(); const r = spawnSync('corepack', ['pnpm', 'run', cmd], { cwd: d, encoding: 'utf8' }); return { ms: Math.round(performance.now() - t), status: r.status, out: r.stdout + r.stderr }; };
const lines = (d) => { let n = 0; const walk = (p) => { for (const f of readdirSync(p)) { const q = join(p, f); statSync(q).isDirectory() ? walk(q) : (n += readFileSync(q, 'utf8').split('\n').length); } }; walk(join(d, 'src/gen')); return n; };
const bad = {
  fetch: `import { login } from './entry';\nexport const x = login; export const y = () => import('./gen/schema');\nimport createClient from 'openapi-fetch';\nimport type { paths } from './gen/schema';\ncreateClient<paths>({ baseUrl: '' }).POST('/login', { body: { emial: 'a', password: 'b' } });\n`,
  orval: `import { login } from './gen/api';\nlogin({ emial: 'a', password: 'b' });\n`,
  heyapi: `import { login } from './gen';\nlogin({ body: { emial: 'a', password: 'b' } });\n`,
};
const out = {};
for (const k of ['fetch', 'orval', 'heyapi']) {
  const d = join(root, 'clients', k);
  const gen = []; let last;
  for (let i = 0; i < 6; i++) { rmSync(join(d, 'src/gen'), { recursive: true, force: true }); last = run(d, 'generate'); if (last.status !== 0) { console.log(k, last.out); break; } if (i > 0) gen.push(last.ms); }
  const b = run(d, 'build');
  let js = 0; const dist = join(d, 'dist'); for (const f of readdirSync(dist)) if (f.endsWith('.js')) js += gzipSync(readFileSync(join(dist, f)), { level: 9 }).length;
  const tsc = (file) => { if (file) writeFileSync(join(d, 'src/bad.ts'), file); const t = spawnSync(join(d, 'node_modules/.bin/tsc'), ['--noEmit', '-p', '.'], { cwd: d, encoding: 'utf8' }); rmSync(join(d, 'src/bad.ts'), { force: true }); return t; };
  const ok = tsc(); const wrong = tsc(bad[k]);
  out[k] = { generateMs: gen, generateMedian: med(gen), generatedLines: lines(d), buildStatus: b.status, bundleGzipBytes: js, tscCleanStatus: ok.status, tscWrongFieldStatus: wrong.status, tscWrongFieldMsg: (wrong.stdout || '').split('\n').filter((l) => /TS\d+/.test(l)).slice(0, 2) };
  console.log(k, JSON.stringify(out[k]));
}
writeFileSync(join(root, 'results/clients.json'), JSON.stringify({ date: new Date().toISOString(), out }, null, 2));
