// Vitest vs Jest on the same 20 API tests (Hono app.request, SQLite file or Mongo via Testcontainers replica set).
// Interleaved: vitest, jest, vitest, jest ... Usage: node bench/testrunners.mjs [runs]
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const api = join(root, 'mono/apps/api');
const runs = Number(process.argv[2] ?? 5);
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const base = { ...process.env, TESTCONTAINERS_RYUK_DISABLED: 'true', CI: '' };
const bin = (n) => join(root, 'mono/node_modules/.bin', n);
const apiBin = (n) => join(api, 'node_modules/.bin', n);
const CMD = {
  vitest: (env) => ({ cmd: bin('vitest'), args: ['run'], env }),
  jest: (env) => ({ cmd: apiBin('jest'), args: [], env: { ...env, NODE_OPTIONS: '--experimental-vm-modules --no-warnings' } }),
};
const out = {};
for (const db of ['sqlite', 'mongodb']) for (const r of ['vitest', 'jest']) out[`${r}/${db}`] = { ms: [], load: [], passed: [] };
for (let i = 0; i <= (process.env.WATCH_ONLY ? -1 : runs); i++) {
  for (const db of ['sqlite', 'mongodb']) {
    for (const r of ['vitest', 'jest']) {
      const c = CMD[r]({ ...base, DB_TYPE: db });
      const t = performance.now();
      const p = spawnSync(c.cmd, c.args, { cwd: api, encoding: 'utf8', env: c.env });
      const ms = Math.round(performance.now() - t);
      const text = p.stdout + p.stderr;
      const m = /Tests\s+(?:\d+ failed \| )?(\d+) passed|Tests:\s+(?:\d+ failed, )?(\d+) passed/.exec(text);
      if (i === 0) continue; // warm-up
      const o = out[`${r}/${db}`];
      o.ms.push(ms); o.load.push(+loadavg()[0].toFixed(1)); o.passed.push(m ? +(m[1] ?? m[2]) : 0);
      if (p.status !== 0) o.failed = (o.failed ?? 0) + 1;
    }
  }
}
// watch-mode start: time from spawn to the line that says the runner is waiting for changes (sqlite)
async function watch(r) {
  const t = performance.now();
  const args = r === 'vitest' ? ['--watch'] : ['--watchAll', '--watchman=false'];
  const c = spawn(r === 'vitest' ? bin('vitest') : apiBin('jest'), args, { cwd: api, env: { ...base, DB_TYPE: 'sqlite', NODE_OPTIONS: r === 'jest' ? '--experimental-vm-modules --no-warnings' : '', FORCE_COLOR: '0' }, stdio: ['pipe', 'pipe', 'pipe'] });
  return await new Promise((res) => {
    let buf = '';
    const on = (d) => { buf += d; if (/Waiting for file changes|Ran all test suites/.test(buf)) { const ms = Math.round(performance.now() - t); c.kill('SIGTERM'); res(ms); } };
    c.stdout.on('data', on); c.stderr.on('data', on);
    setTimeout(() => { c.kill('SIGTERM'); res(null); }, 60000);
  });
}
const w = { vitest: [], jest: [] };
for (let i = 0; i <= runs; i++) for (const r of ['vitest', 'jest']) { const ms = await watch(r); if (i > 0) w[r].push(ms); }
const summary = {};
for (const [k, o] of Object.entries(out)) if (o.ms.length) summary[k] = { medianMs: med(o.ms), minMs: Math.min(...o.ms), maxMs: Math.max(...o.ms), runs: o.ms, testsPassed: [...new Set(o.passed)], failedRuns: o.failed ?? 0, loadAvgRange: [Math.min(...o.load), Math.max(...o.load)] };
for (const r of ['vitest', 'jest']) summary[`watch-start/${r}`] = { medianMs: med(w[r]), minMs: Math.min(...w[r]), maxMs: Math.max(...w[r]), runs: w[r] };
const cfg = (f) => readFileSync(join(api, f), 'utf8').split('\n').filter((l) => l.trim()).length;
summary.configLines = { vitest: cfg('vitest.config.ts') + cfg('test/global-setup.ts'), jest: cfg('jest.config.cjs') + cfg('test/jest-global-setup.mjs') + cfg('test/jest-global-teardown.mjs'), vitestFiles: ['vitest.config.ts', 'test/global-setup.ts'], jestFiles: ['jest.config.cjs', 'test/jest-global-setup.mjs', 'test/jest-global-teardown.mjs'] };
writeFileSync(join(root, process.env.WATCH_ONLY ? 'results/testrunners-watch.json' : 'results/testrunners.json'), JSON.stringify({ date: new Date().toISOString(), runs, vitest: '5.1.2', jest: '30.5.2', 'ts-jest': '29.4.15', summary }, null, 2));
console.log(JSON.stringify(summary, null, 1));
