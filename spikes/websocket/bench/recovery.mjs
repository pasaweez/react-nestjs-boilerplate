// usage: node recovery.mjs <ts|go> <adapter> out.json  -- connection state recovery across a restart of instance A
// Client on A in room area:1. A is killed. Instance B emits to area:1 while A is down. A restarts. Does the client get the missed message without resubscribing?
import fs from 'node:fs';
import { io } from 'socket.io-client';
import { freePorts, portOpen, ensureKeys, mint, startServer, flushRedis, sleep, now, crossReady } from './lib.mjs';
const [impl, adapter, outFile, sig = 'SIGKILL'] = process.argv.slice(2);
await ensureKeys(); flushRedis();
const base = (await freePorts(1))[0]; if (await portOpen(base + 1)) throw new Error('busy');
let A = startServer({ impl, adapter, port: base, instance: 'A', recovery: true }); const B = startServer({ impl, adapter, port: base + 1, instance: 'B', recovery: true });
await A.healthy(); await B.healthy(); await crossReady(io, A, B, await mint('probe'));
const out = { impl, adapter, recovery: true, kill_signal: sig };
const c = io(A.url, { auth: (cb) => mint('u1').then((token) => cb({ token })), transports: ['websocket'] });
const got = []; c.on('quake.new', (p) => got.push(p.id)); const ev = [];
c.on('connect', () => ev.push(`connect recovered=${c.recovered}`)); c.on('disconnect', (r) => ev.push('disconnect:' + r));
await new Promise((r) => c.once('connect', r)); await new Promise((r) => c.emit('subscribe', { areaId: 1 }, r));
await B.emit('area:1', { id: 'before' }); await sleep(300);
await A.kill(sig); await sleep(300);
await B.emit('area:1', { id: 'missed-while-A-down' }); await sleep(300);
A = startServer({ impl, adapter, port: base, instance: 'A', recovery: true }); await A.healthy();
await new Promise((r) => { if (c.connected && ev.some((e) => e.startsWith('disconnect'))) return r(); const t = setInterval(() => { if (c.connected) { clearInterval(t); r(); } }, 50); setTimeout(r, 15000); });
await sleep(1500);
out.client_recovered_flag = c.recovered; out.events = ev; out.received = got;
await B.emit('area:1', { id: 'after' }); await sleep(500); out.received_after_new_emit = got;
out.note = 'No resubscribe call in the connect handler. recovered=true means server restored rooms and replayed missed packets.';
console.log(JSON.stringify(out)); if (outFile) fs.writeFileSync(outFile, JSON.stringify(out, null, 2));
c.close(); process.exit(0);
