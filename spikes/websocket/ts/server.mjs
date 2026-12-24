// Quake Watch Socket.IO server (TS). Env: PORT, REDIS_URL, ADAPTER=none|classic|sharded|streams, PUBKEY_FILE, RECOVERY=1, INSTANCE
import http from 'node:http';
import fs from 'node:fs';
import { Server } from 'socket.io';
import { Redis } from 'ioredis';
import { createAdapter, createShardedAdapter } from '@socket.io/redis-adapter';
import { createAdapter as createStreamsAdapter } from '@socket.io/redis-streams-adapter';
import { jwtVerify, importSPKI } from 'jose';

const { PORT = '3001', REDIS_URL = 'redis://127.0.0.1:56700', ADAPTER = 'classic', PUBKEY_FILE, RECOVERY, INSTANCE = 'A' } = process.env;
const ISS = 'https://api.quakewatch.test', AUD = 'quakewatch-api';
const pub = await importSPKI(fs.readFileSync(PUBKEY_FILE, 'utf8'), 'RS256');

// Same validator as docs/research/security.md (verifyAccess): alg allow-list, iss, aud, typ, required exp+sub. HTTP middleware would call the same function.
export async function verifyAccess(token) {
  const { payload } = await jwtVerify(token, pub, { algorithms: ['RS256'], issuer: ISS, audience: AUD, typ: 'at+jwt', clockTolerance: 0, requiredClaims: ['exp', 'sub'] });
  return { userId: payload.sub, exp: payload.exp };
}

const httpServer = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const body = async () => { const c = []; for await (const x of req) c.push(x); return c.length ? JSON.parse(Buffer.concat(c)) : {}; };
  const json = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (url.pathname === '/health') return json({ ok: true, pid: process.pid, instance: INSTANCE, impl: 'ts', adapter: ADAPTER, sockets: io.engine.clientsCount });
  if (url.pathname === '/emit' && req.method === 'POST') { // emit from THIS instance to a room (F4 test)
    const { room, event = 'quake.new', payload } = await body();
    io.to(room).emit(event, { ...payload, ts: payload?.ts ?? now(), from: INSTANCE }); return json({ ok: true });
  }
  if (url.pathname === '/bench/start' && req.method === 'POST') {
    const { rooms, seconds = 60, intervalMs = 1000, pad = 150 } = await body();
    const padStr = 'x'.repeat(pad); let n = 0;
    rooms.forEach((r, i) => setTimeout(() => {
      let seq = 0;
      const t = setInterval(() => {
        seq++; io.to(`area:${r}`).emit('quake.new', { id: `q${r}-${seq}`, area: r, seq, ts: now(), mag: 4.5, place: padStr });
        if (seq >= seconds) clearInterval(t);
      }, intervalMs);
    }, (i * intervalMs) / rooms.length));
    return json({ ok: true, rooms: rooms.length });
  }
  json({ error: 'not found' }, 404);
});
const now = () => performance.timeOrigin + performance.now();

const opts = { serveClient: false, cors: { origin: true } };
if (RECOVERY) opts.connectionStateRecovery = { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: false };
const io = new Server(httpServer, opts);
if (ADAPTER === 'classic' || ADAPTER === 'sharded') {
  const p = new Redis(REDIS_URL), s = p.duplicate();
  io.adapter(ADAPTER === 'classic' ? createAdapter(p, s) : createShardedAdapter(p, s, { subscriptionMode: 'dynamic' }));
} else if (ADAPTER === 'streams') {
  io.adapter(createStreamsAdapter(new Redis(REDIS_URL)));
}

io.use(async (socket, next) => { // S3: handshake auth
  try { socket.data.user = await verifyAccess(socket.handshake.auth?.token); next(); }
  catch (e) { const err = new Error('unauthorized'); err.data = { code: 'UNAUTHORIZED' }; next(err); }
});
io.on('connection', (socket) => {
  socket.on('subscribe', ({ areaId } = {}, ack) => {
    if (!/^\d{1,9}$/.test(String(areaId))) return ack?.({ ok: false, error: 'bad_area' });
    socket.join(`area:${areaId}`); ack?.({ ok: true, room: `area:${areaId}`, instance: INSTANCE });
  });
  socket.on('unsubscribe', ({ areaId } = {}, ack) => { socket.leave(`area:${areaId}`); ack?.({ ok: true }); });
});
httpServer.listen(Number(PORT), '127.0.0.1', () => console.log(`ts ${INSTANCE} :${PORT} adapter=${ADAPTER}`));
const stop = () => { io.close(() => setTimeout(() => process.exit(0), 200)); setTimeout(() => process.exit(0), 5000).unref(); }; // graceful: disconnect clients (persists recovery sessions), then exit
process.on('SIGTERM', stop); process.on('SIGINT', stop);
