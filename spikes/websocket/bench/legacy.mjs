import { io } from 'socket.io-client';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { ROOT, sleep } from './lib.mjs';
const port = 56795; const srv = spawn(path.join(ROOT, 'go-legacy/legacy'), [], { env: { ...process.env, PORT: String(port) } });
let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
await sleep(800);
const out = {};
for (const transports of [['websocket'], ['polling']]) {
  out[transports[0]] = await new Promise((resolve) => {
    const c = io(`http://127.0.0.1:${port}`, { transports, reconnection: false, timeout: 4000 });
    c.on('connect', () => { resolve({ connected: true }); c.close(); });
    c.on('connect_error', (e) => { resolve({ connected: false, message: e.message, description: String(e.description ?? ''), type: e.type, data: e.data }); c.close(); });
  });
}
// raw look at what the server answers to an Engine.IO v4 handshake
const r = await fetch(`http://127.0.0.1:${port}/socket.io/?EIO=4&transport=polling`); out.raw_EIO4 = { status: r.status, body: (await r.text()).slice(0, 200) };
const r3 = await fetch(`http://127.0.0.1:${port}/socket.io/?EIO=3&transport=polling`); out.raw_EIO3 = { status: r3.status, body: (await r3.text()).slice(0, 200) };
out.server_log = log.slice(0, 400);
console.log(JSON.stringify(out, null, 1)); fs.writeFileSync('../results-raw/legacy-googollee.json', JSON.stringify(out, null, 2));
srv.kill('SIGKILL'); process.exit(0);
