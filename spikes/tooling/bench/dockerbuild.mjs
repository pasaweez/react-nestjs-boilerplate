// Docker build time for the api image with each tool's prune step.
// cold  = --no-cache (pnpm store cache mount and base images stay, so npm downloads are warm: say so in the report)
// webchange = layer cache kept, one file in apps/web changed, then rebuild api (does an unrelated change invalidate api's layers?)
// apichange = layer cache kept, one file in apps/api/src changed, rebuild api
// Usage: node bench/dockerbuild.mjs [runs]
import { spawnSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const mono = join(root, 'mono');
const runs = Number(process.argv[2] ?? 5);
const tools = (process.argv[3] ?? 'turbo,moon,nx').split(',');
const outName = process.argv[4] ?? 'dockerbuild.json';
const first = process.env.SKIPWARM ? 1 : 0; // SKIPWARM=1: no warm-up pass (base images and pnpm store are already warm)
const T = {
  turbo: ['-f', 'docker/node.turbo.Dockerfile', '--build-arg', 'PKG=@rnb/api'],
  moon: ['-f', 'docker/node.moon.Dockerfile', '--build-arg', 'PROJECT=api', '--build-arg', 'PKG=@rnb/api'],
  nx: ['-f', 'docker/node.nx.Dockerfile', '--build-arg', 'PKG=@rnb/api', '--build-arg', 'APP=api'],
};
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const build = (t, extra = []) => {
  const t0 = performance.now();
  const r = spawnSync('docker', ['build', '-q', ...extra, ...T[t], '-t', `tool-api-${t}`, '.'], { cwd: mono, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(t + ': ' + r.stderr.slice(-3000));
  return { ms: Math.round(performance.now() - t0), load: +loadavg()[0].toFixed(1) };
};
const touch = (f, n) => appendFileSync(join(mono, f), `\n// bench${n}-${Date.now()}\n`);
const res = Object.fromEntries(tools.map((t) => [t, { cold: [], webchange: [], apichange: [] }]));
for (let i = first; i <= runs; i++) {
  for (const t of tools) {
    const cold = build(t, ['--no-cache']);
    touch('apps/web/src/pages/Areas.tsx', i); const web = build(t);
    touch('apps/api/src/app.ts', i); const api = build(t);
    spawnSync('git', ['checkout', '--', 'apps/web/src/pages/Areas.tsx', 'apps/api/src/app.ts'], { cwd: mono });
    if (i === 0) continue;
    res[t].cold.push(cold.ms); res[t].webchange.push(web.ms); res[t].apichange.push(api.ms);
    console.log(i, t, 'cold', cold.ms, 'webchange', web.ms, 'apichange', api.ms, 'load', cold.load);
  }
}
const summary = {};
for (const [t, r] of Object.entries(res)) summary[t] = Object.fromEntries(Object.entries(r).map(([k, a]) => [k, { medianMs: med(a), minMs: Math.min(...a), maxMs: Math.max(...a), runs: a }]));
writeFileSync(join(root, 'results', outName), JSON.stringify({ date: new Date().toISOString(), runs, summary }, null, 2));
console.log(JSON.stringify(summary, null, 1));
