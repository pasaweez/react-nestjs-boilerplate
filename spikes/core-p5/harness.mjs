// usage: node harness.mjs <label> <script> [K=V ...]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const [label, script, ...kv] = process.argv.slice(2);
const env = { ...process.env, NO_COLOR: '1', ...Object.fromEntries(kv.map((s) => s.split('='))) };
mkdirSync(dir + 'logs', { recursive: true });
for (let run = 1; run <= 3; run++) {
  const t = performance.now();
  let out = '';
  const r = await new Promise((res) => {
    const c = spawn(process.execPath, [dir + script], { env });
    let timedOut = false;
    const k = setTimeout(() => { timedOut = true; c.kill('SIGKILL'); }, 30000);
    c.stdout.on('data', (d) => (out += d));
    c.stderr.on('data', (d) => (out += d));
    c.on('close', (code, signal) => { clearTimeout(k); res({ code, signal, timedOut }); });
  });
  writeFileSync(`${dir}logs/${label}-${run}.log`, out.slice(0, 200000));
  const marks = out.split('\n').filter((l) => l.startsWith('[mark]')).map((l) => l.slice(7));
  console.log(`${label} run${run} code=${r.code} signal=${r.signal} timeout=${r.timedOut} wall=${Math.round(performance.now() - t)}ms ECONNREFUSED=${(out.match(/ECONNREFUSED/g) ?? []).length} lines=${out.split('\n').length - 1}`);
  console.log('   ' + marks.join(' | '));
}
