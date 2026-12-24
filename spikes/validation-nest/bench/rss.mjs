import { spawn, execSync } from 'node:child_process';
import autocannon from 'autocannon';
const { cases } = await import('../dist/bench/cases.js');
const body = JSON.stringify(cases[0][1]);
for (const v of ['a', 'b']) {
  const p = spawn('node', ['dist/src/server.js'], { env: { ...process.env, VARIANT: v, PORT: '3210' }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 4000));
  const rss = () => (Number(execSync(`ps -o rss= -p ${p.pid}`).toString().trim()) / 1024).toFixed(0);
  const idle = rss();
  const out = [];
  for (let i = 0; i < 3; i++) { await autocannon({ url: 'http://127.0.0.1:3210/areas', method: 'POST', connections: 16, duration: 8, headers: { 'content-type': 'application/json', authorization: 'Bearer demo' }, body }); out.push(rss()); }
  console.log(v, 'idle MiB', idle, 'after 3 x 8s valid runs', out.join(','));
  p.kill(); await new Promise((r) => setTimeout(r, 1000));
}
