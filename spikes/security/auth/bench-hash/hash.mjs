// Password-hash timing (security parameter, not a speed ranking). Median of 20 after 3 warm-ups, run twice.
import { hash as nrHash, verify as nrVerify, Algorithm } from '../ts/node_modules/@node-rs/argon2/index.js';
import argon2 from '../ts/node_modules/argon2/argon2.cjs';
import bcrypt from '../ts/node_modules/bcrypt/bcrypt.js';
import bcryptjs from '../ts/node_modules/bcryptjs/index.js';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const pw = 'correct horse battery staple';
const med = (a) => { const s = [...a].sort((x, y) => x - y); return (s[9] + s[10]) / 2; };
const cfgs = {
  'argon2id m=19456,t=2,p=1 (@node-rs/argon2)': () => nrHash(pw, { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }),
  'argon2id m=19456,t=2,p=1 (argon2)': () => argon2.hash(pw, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }),
  'argon2id m=47104,t=1,p=1 (@node-rs/argon2)': () => nrHash(pw, { algorithm: Algorithm.Argon2id, memoryCost: 47104, timeCost: 1, parallelism: 1 }),
  'argon2id m=47104,t=1,p=1 (argon2)': () => argon2.hash(pw, { type: argon2.argon2id, memoryCost: 47104, timeCost: 1, parallelism: 1 }),
  'bcrypt cost=10 (bcrypt native)': () => bcrypt.hash(pw, 10),
  'bcrypt cost=12 (bcrypt native)': () => bcrypt.hash(pw, 12),
  'bcrypt cost=10 (bcryptjs pure JS)': () => bcryptjs.hash(pw, 10),
};
const out = { machine: execSync('sysctl -n machdep.cpu.brand_string').toString().trim(), node: process.version, runs: [] };
for (let run = 1; run <= 5; run++) {
  const load = execSync('sysctl -n vm.loadavg').toString().trim(); const r = { run, loadavg_before: load, ms: {}, sample: {} };
  for (const [name, fn] of Object.entries(cfgs)) {
    for (let i = 0; i < 3; i++) await fn();
    const t = []; let last;
    for (let i = 0; i < 20; i++) { const s = process.hrtime.bigint(); last = await fn(); t.push(Number(process.hrtime.bigint() - s) / 1e6); }
    r.ms[name] = { median: +med(t).toFixed(1), min: +Math.min(...t).toFixed(1), max: +Math.max(...t).toFixed(1) }; r.sample[name] = last.replace(/(\$[^$]+\$)([^$]+)$/, '$1<salt+hash>').slice(0, 60);
  }
  out.runs.push(r);
}
// 72-byte behaviour
const p72 = 'a'.repeat(72), p73 = p72 + 'X';
out.bcrypt72 = { 'bcrypt native: hash(72 a) verifies 73-byte pw': await bcrypt.compare(p73, await bcrypt.hash(p72, 10)), 'bcryptjs: hash(72 a) verifies 73-byte pw': await bcryptjs.compare(p73, await bcryptjs.hash(p72, 10)) };
try { await bcrypt.hash('a'.repeat(100), 10); out.bcrypt72['bcrypt native: hash(100 bytes) throws'] = false; } catch (e) { out.bcrypt72['bcrypt native: hash(100 bytes) throws'] = e.message; }
out.argon2_verify_roundtrip = await nrVerify(await nrHash(pw, { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }), pw);
fs.writeFileSync(new URL('hash-ts.json', import.meta.url), JSON.stringify(out, null, 2)); console.log(JSON.stringify(out, null, 2));
