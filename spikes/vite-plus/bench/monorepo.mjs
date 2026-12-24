// Monorepo bench: Turborepo vs Vite+ (`vp run`) over the same skeleton (mono/).
// Usage: node bench/monorepo.mjs [reps] [tools,comma]   Runs are interleaved by tool inside each rep.
// Scenarios per tool: cold (tool caches, dist, bin, generated files cleared), cached (rerun),
// contracts (spec edited, plain rerun = cache decides), web (one web file edited, plain rerun),
// and for turbo also contracts-aff / web-aff with `--affected` (separate edits, so the cache holds no result for them).
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const mono = join(root, 'mono');
const reps = Number(process.argv[2] ?? 5);
const toolNames = (process.argv[3] ?? 'turbo,vp').split(',');
const PNPM = ['corepack', 'pnpm', 'exec'];
const env = {
  ...process.env, TURBO_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1', TURBO_SCM_BASE: 'HEAD', TURBO_DAEMON: 'false',
  TESTCONTAINERS_RYUK_DISABLED: 'true', CI: '',
};
const TOOLS = {
  turbo: {
    run: [...PNPM, 'turbo', 'run', 'build', 'test', '--no-daemon'],
    affected: [...PNPM, 'turbo', 'run', 'build', 'test', '--no-daemon', '--affected'],
    cache: ['.turbo', 'node_modules/.cache/turbo'],
    executed: (o) => { const m = /Tasks:\s+(\d+) successful, (\d+) total[\s\S]*?Cached:\s+(\d+) cached/.exec(o); return m ? { total: +m[2], cached: +m[3] } : null; },
    files: ['turbo.json', 'apps/api-go/package.json'],
  },
  vp: {
    run: [...PNPM, 'vp', 'run', 'ci'],
    cache: ['node_modules/.vite/task-cache'],
    executed: (o) => { const m = /vp run: (\d+)\/(\d+) cache hit/.exec(o); return m ? { total: +m[2], cached: +m[1] } : null; },
    files: ['vite.config.ts', 'apps/api-go/package.json'],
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
const SNAP = ['packages/contracts/spec/openapi.yaml', 'packages/contracts/src/schema.ts', 'apps/api-go/gen/types.gen.go', 'apps/web/src/pages/Areas.tsx'];
for (const f of SNAP) copyFileSync(join(mono, f), join(mono, f) + '.bench-orig');
const restore = () => { for (const f of SNAP) copyFileSync(join(mono, f) + '.bench-orig', join(mono, f)); };
const edit = {
  contracts: (n) => sh(`sed -i '' 's#description: Unix ms[^}]*}#description: Unix ms bench${n} }#' packages/contracts/spec/openapi.yaml`),
  web: (n) => sh(`echo '// bench${n}' >> apps/web/src/pages/Areas.tsx`),
};
const SC = (t) => (t === 'turbo' ? ['cold', 'cached', 'cached2', 'contracts', 'web', 'contractsAff', 'webAff'] : ['cold', 'cached', 'cached2', 'contracts', 'web']);
const results = {};
for (const t of toolNames) { results[t] = {}; for (const s of SC(t)) results[t][s] = []; }
const loc = (t) => TOOLS[t].files.reduce((n, f) => n + readFileSync(join(mono, f), 'utf8').split('\n').filter((l) => l.trim()).length, 0);

for (let rep = 0; rep <= reps; rep++) { // rep 0 = warm-up, discarded
  for (const t of toolNames) {
    clean(t);
    const r = {};
    r.cold = timed(t, TOOLS[t].run, 'cold', rep);
    r.cached = timed(t, TOOLS[t].run, 'cached', rep);
    r.cached2 = timed(t, TOOLS[t].run, 'cached2', rep); // third run in a row: does a fixed point exist?
    // After each edit the file is restored and one unmeasured run re-primes the tool's cache with the original state
    // (vp keeps one entry per task, so a reverted file is a miss; turbo keeps every hash, so this run is a full hit there).
    const rebase = () => timed(t, TOOLS[t].run, 'rebase', rep);
    edit.contracts(rep); r.contracts = timed(t, TOOLS[t].run, 'contracts', rep); restore(); rebase();
    edit.web(rep); r.web = timed(t, TOOLS[t].run, 'web', rep); restore(); rebase();
    if (t === 'turbo') {
      edit.contracts(rep + 1000); r.contractsAff = timed(t, TOOLS[t].affected, 'contractsAff', rep); restore(); rebase();
      edit.web(rep + 1000); r.webAff = timed(t, TOOLS[t].affected, 'webAff', rep); restore(); rebase();
    }
    if (rep === 0) continue;
    for (const s of SC(t)) results[t][s].push(r[s]);
    console.log(rep, t, SC(t).map((s) => `${s} ${r[s].ms} (${r[s].executed}/${r[s].total}${r[s].status ? ' FAIL' : ''})`).join(' | '), 'load', r.cold.load);
  }
}
for (const f of SNAP) rmSync(join(mono, f) + '.bench-orig');
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const summary = {};
for (const t of toolNames) {
  summary[t] = { configLines: loc(t) };
  for (const s of SC(t)) {
    const ms = results[t][s].map((r) => r.ms);
    summary[t][s] = { medianMs: med(ms), minMs: Math.min(...ms), maxMs: Math.max(...ms), executed: results[t][s].map((r) => r.executed), total: results[t][s][0].total, failed: results[t][s].filter((r) => r.status !== 0).length, loadAvgRange: [Math.min(...results[t][s].map((r) => r.load)), Math.max(...results[t][s].map((r) => r.load))] };
  }
}
writeFileSync(join(root, 'results/monorepo.json'), JSON.stringify({ date: new Date().toISOString(), reps, summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 1));
