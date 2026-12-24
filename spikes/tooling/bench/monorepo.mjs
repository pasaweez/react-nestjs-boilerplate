// Monorepo bench: turbo vs nx vs moon over the same skeleton (mono/).
// Usage: node bench/monorepo.mjs [reps] [tools,comma]  Runs are interleaved by tool inside each rep.
// Scenarios: cold (tool caches, dist, generated files cleared), cached (rerun, no change),
// contracts (spec edited, affected run), web (one web file edited, affected run).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const mono = join(root, 'mono');
const reps = Number(process.argv[2] ?? 5);
const toolNames = (process.argv[3] ?? 'turbo,nx,moon').split(',');
const PNPM = ['corepack', 'pnpm', 'exec'];
const env = {
  ...process.env, TURBO_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1', TURBO_SCM_BASE: 'HEAD', TURBO_DAEMON: 'false',
  NX_DAEMON: 'false', NX_NO_CLOUD: 'true', NX_TUI: 'false', NX_ADD_PLUGINS: 'false', NX_ANALYTICS: 'false',
  MOON_TELEMETRY: 'false', NX_CACHE_DIRECTORY: join(mono, '.nx/cache'), TESTCONTAINERS_RYUK_DISABLED: 'true', CI: '',
};
const TOOLS = {
  turbo: {
    run: [...PNPM, 'turbo', 'run', 'build', 'test', '--no-daemon'],
    affected: [...PNPM, 'turbo', 'run', 'build', 'test', '--no-daemon', '--affected'],
    cache: ['.turbo', 'node_modules/.cache/turbo'],
    executed: (o) => { const m = /Tasks:\s+(\d+) successful, (\d+) total[\s\S]*?Cached:\s+(\d+) cached/.exec(o); return m ? { total: +m[2], cached: +m[3] } : null; },
    files: ['turbo.json', 'apps/api-go/package.json'],
  },
  nx: {
    run: [...PNPM, 'nx', 'run-many', '-t', 'build', 'test'],
    affected: [...PNPM, 'nx', 'affected', '-t', 'build', 'test', '--base=HEAD'],
    cache: ['.nx'],
    executed: (o) => { const t = /NX\s+(\d+) tasks?:/.exec(o) ?? /Successfully ran targets? .* for (\d+) projects?/.exec(o); const c = /NX\s+\d+ tasks?:.*?(\d+) cached/.exec(o); return t ? { total: +t[1], cached: c ? +c[1] : 0 } : null; },
    files: ['nx.json', 'apps/api-go/package.json'],
  },
  moon: {
    run: [...PNPM, 'moon', 'run', ':build', ':test'],
    affected: [...PNPM, 'moon', 'run', ':build', ':test', '--affected', '--downstream', 'deep', '--include-relations'],
    cache: ['.moon/cache'],
    executed: (o) => { const m = /Tasks: (\d+) completed(?: \((\d+) cached\))?/.exec(o); return m ? { total: +m[1], cached: +(m[2] ?? 0) } : null; },
    files: ['.moon/workspace.yml', '.moon/tasks/all.yml', '.moon/toolchains.yml', 'apps/api/moon.yml', 'apps/worker/moon.yml', 'apps/mcp/moon.yml', 'apps/web/moon.yml', 'packages/db/moon.yml', 'apps/api-go/moon.yml'],
  },
};
const sh = (cmd, opts = {}) => spawnSync('bash', ['-c', cmd], { cwd: mono, encoding: 'utf8', env, maxBuffer: 1 << 28, ...opts });
const clean = (t) => {
  for (const c of TOOLS[t].cache) rmSync(join(mono, c), { recursive: true, force: true });
  sh('rm -rf apps/*/dist packages/*/dist apps/api-go/bin');
};
const q = (a) => a.map((x) => `'${x}'`).join(' ');
function timed(t, args, label, rep) {
  const t0 = performance.now();
  const r = sh(q(args));
  const ms = Math.round(performance.now() - t0);
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  const raw = join(root, 'results/raw'); mkdirSync(raw, { recursive: true });
  if (rep <= 1) writeFileSync(join(raw, `${t}-${label}.log`), out);
  const ex = TOOLS[t].executed(out.replace(/\x1b\[[0-9;]*m/g, ''));
  return { ms, status: r.status, executed: ex ? ex.total - ex.cached : null, total: ex?.total ?? null, load: +loadavg()[0].toFixed(1) };
}
const edit = {
  contracts: (n) => sh(`sed -i '' 's#description: Unix ms[^}]*}#description: Unix ms bench${n} }#' packages/contracts/spec/openapi.yaml`),
  web: (n) => sh(`echo '// bench${n}' >> apps/web/src/pages/Areas.tsx`),
};
const revert = { contracts: 'git checkout -- packages/contracts/spec/openapi.yaml', web: 'git checkout -- apps/web/src/pages/Areas.tsx' };
const results = {};
for (const t of toolNames) results[t] = { cold: [], cached: [], contracts: [], web: [] };
const loc = (t) => TOOLS[t].files.reduce((n, f) => n + readFileSync(join(mono, f), 'utf8').split('\n').filter((l) => l.trim()).length, 0);

for (let rep = 0; rep <= reps; rep++) { // rep 0 = warm-up, discarded (also fills the pnpm/go/tsc OS caches)
  for (const t of toolNames) {
    clean(t);
    const cold = timed(t, TOOLS[t].run, 'cold', rep);
    const cached = timed(t, TOOLS[t].run, 'cached', rep);
    edit.contracts(rep); const c = timed(t, TOOLS[t].affected, 'contracts', rep); sh(revert.contracts); sh('git checkout -- packages/contracts apps/api-go/gen');
    edit.web(rep); const w = timed(t, TOOLS[t].affected, 'web', rep); sh(revert.web);
    sh('git checkout -- packages/contracts apps/api-go/gen 2>/dev/null');
    if (rep === 0) continue;
    results[t].cold.push(cold); results[t].cached.push(cached); results[t].contracts.push(c); results[t].web.push(w);
    console.log(rep, t, 'cold', cold.ms, 'cached', cached.ms, 'contracts', c.ms, `(${c.executed}/${c.total})`, 'web', w.ms, `(${w.executed}/${w.total})`);
  }
}
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const summary = {};
for (const t of toolNames) {
  summary[t] = { configLines: loc(t) };
  for (const s of ['cold', 'cached', 'contracts', 'web']) {
    const ms = results[t][s].map((r) => r.ms);
    summary[t][s] = { medianMs: med(ms), minMs: Math.min(...ms), maxMs: Math.max(...ms), executed: results[t][s].map((r) => r.executed), total: results[t][s][0].total, failed: results[t][s].filter((r) => r.status !== 0).length, loadAvgRange: [Math.min(...results[t][s].map((r) => r.load)), Math.max(...results[t][s].map((r) => r.load))] };
  }
}
writeFileSync(join(root, 'results/monorepo.json'), JSON.stringify({ date: new Date().toISOString(), reps, versions: { turbo: '2.11.17', nx: '24.1.1', moon: '2.6.10' }, summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 1));
