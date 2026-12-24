// Latin-square rotation: run r starts the candidate list at offset r, so every candidate sits in every position once (3 runs x rotation).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
const cands = [['ts', 'classic'], ['go', 'classic'], ['ts', 'streams'], ['go', 'streams'], ['ts', 'sharded'], ['go', 'sharded']];
const HR = process.env.HEADROOM === '1'; // headroom probe: 10x message rate (100 ms per room), 300 ticks = 30 s
const prefix = HR ? 'hr' : 'load';
const runs = +(process.argv[2] ?? 3); const start = +(process.argv[3] ?? 0);
for (let r = start; r < runs; r++) {
  const order = cands.map((_, i) => cands[(i + r * 2) % cands.length]); // rotate by 2 each run
  for (const [impl, adapter] of order) {
    const out = `../results-raw/${prefix}-${impl}-${adapter}-r${r + 1}.json`;
    console.log(new Date().toISOString(), 'run', r + 1, impl, adapter, 'load', os.loadavg().map((x) => x.toFixed(2)).join(' '));
    const p = spawnSync(process.execPath, ['load.mjs', impl, adapter, out, ...(HR ? ['1000', '50', '300'] : [])], { env: { ...process.env, ...(HR ? { INTERVAL_MS: '100' } : {}) }, timeout: 240000, encoding: 'utf8' });
    if (p.status !== 0 || !fs.existsSync(out)) console.log('FAILED', impl, adapter, r + 1, p.stderr?.slice(0, 300));
  }
}
console.log('DONE');
