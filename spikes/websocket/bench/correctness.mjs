// usage: node correctness.mjs <ts|go> <adapter> [out.json]   checks 1-4 (S3, rooms, F4, restart)
import fs from 'node:fs';
import { io } from 'socket.io-client';
import { redisCli, freePorts, portOpen, crossReady, ensureKeys, mint, b64, startServer, flushRedis, sleep, load, ISS, AUD, now } from './lib.mjs';

const [impl, adapter, outFile] = process.argv.slice(2);
await ensureKeys();
const base = (await freePorts(1))[0]; // random free port in 56740-56798; base+1 may be taken, checked below
if (await portOpen(base + 1)) throw new Error('base+1 busy');
const res = { impl, adapter, load_before: load(), checks: {} };
const rec = (k, v) => { res.checks[k] = v; console.log(k, JSON.stringify(v)); };

const connect = (url, auth, opts = {}) => new Promise((resolve) => {
  const s = io(url, { auth, reconnection: false, transports: ['websocket'], ...opts });
  const t = setTimeout(() => { s.close(); resolve({ ok: false, error: 'timeout' }); }, 5000);
  s.on('connect', () => { clearTimeout(t); resolve({ ok: true, socket: s }); });
  s.on('connect_error', (e) => { clearTimeout(t); s.close(); resolve({ ok: false, message: e.message, data: e.data }); });
});
const sub = (s, areaId) => new Promise((r) => s.emit('subscribe', { areaId }, r));
const collect = (s) => { const got = []; s.on('quake.new', (p) => got.push({ ...p, rx: now() })); return got; };

flushRedis();
let A = startServer({ impl, adapter, port: base, instance: 'A' }), B = startServer({ impl, adapter, port: base + 1, instance: 'B' });
try {
  rec('health', [await A.healthy(), await B.healthy()]);
  rec('cross_ready_ms_after_healthy', await crossReady(io, A, B, await mint('probe')));

  // ---- 1 / S3: handshake auth
  const now_s = Math.floor(Date.now() / 1000);
  const bad = {
    no_token: undefined, garbage: 'abc.def.ghi', expired: await mint('u1', { now: now_s - 1000, ttl: 10 }),
    no_exp: await mint('u1', { noExp: true }), wrong_aud: await mint('u1', { aud: 'other' }), wrong_iss: await mint('u1', { iss: 'https://evil' }),
    wrong_typ: await mint('u1', { typ: 'JWT' }), alg_none: `${b64({ alg: 'none', typ: 'at+jwt' })}.${b64({ sub: 'u1', iss: ISS, aud: AUD, exp: now_s + 900 })}.`,
  };
  const s3 = {};
  const good = await connect(A.url, { token: await mint('u1') });
  s3.valid_ws = good.ok; good.socket?.close();
  const goodPoll = await connect(A.url, { token: await mint('u1') }, { transports: ['polling', 'websocket'] });
  s3.valid_polling_then_upgrade = goodPoll.ok; goodPoll.socket?.close();
  for (const [k, t] of Object.entries(bad)) { const r = await connect(A.url, t === undefined ? {} : { token: t }); s3[k] = r.ok ? 'ACCEPTED(bad)' : { rejected: true, message: r.message, data: r.data }; r.socket?.close(); }
  // rejection also over polling transport
  const rp = await connect(A.url, { token: bad.expired }, { transports: ['polling'] }); s3.expired_polling = rp.ok ? 'ACCEPTED(bad)' : { rejected: true, message: rp.message, data: rp.data };
  rec('1_S3_auth', s3);

  // ---- 2 rooms + 3 cross-instance
  const tok = await mint('u1');
  const mk = async (srv, area) => { const c = (await connect(srv.url, { token: tok })).socket; const ack = await sub(c, area); return { c, got: collect(c), ack, area, inst: srv.instance }; };
  const X = await mk(A, 1), Y = await mk(B, 1), Z = await mk(A, 2), W = await mk(B, 2);
  await sleep(300);
  const sum = () => Object.fromEntries([['X_A_room1', X], ['Y_B_room1', Y], ['Z_A_room2', Z], ['W_B_room2', W]].map(([n, o]) => [n, o.got.length]));
  rec('2_subscribe_ack', { X: X.ack, Y: Y.ack, bad_area: await sub(X.c, 'x;drop') });
  await A.emit('area:1', { id: 'm1' }); await sleep(500);
  const afterA = sum(); // emitted on A into room 1: X same instance, Y other instance
  if (Y.got.length === 0) { // diagnostics: was it transient or persistent?
    const diag = { channels: redisCli('PUBSUB', 'CHANNELS').split('\n').slice(0, 8), clients: redisCli('CLIENT', 'LIST').split('\n').length, logA: A.log.slice(-300), logB: B.log.slice(-300), load: load() };
    await sleep(2000); await A.emit('area:1', { id: 'm1-retry' }); await sleep(700); diag.retry_Y_got = Y.got.length; res.diag = diag; console.log('DIAG', JSON.stringify(diag));
  }
  rec('2_room_isolation_emit_on_A', { received: afterA, expect: { X_A_room1: 1, Y_B_room1: 1, Z_A_room2: 0, W_B_room2: 0 }, payload_sample: X.got[0] });
  await B.emit('area:2', { id: 'm2' }); await sleep(500);
  const afterB = sum();
  rec('3_F4_cross_instance_emit_on_B', { received: afterB, expect: { X_A_room1: 1, Y_B_room1: 1, Z_A_room2: 1, W_B_room2: 1 }, cross_latency_ms_Z: Z.got[0] ? +(Z.got[0].rx - Z.got[0].ts).toFixed(2) : null });
  [X, Y, Z, W].forEach((o) => o.c.close());

  // ---- 4 restart
  const t4 = {};
  const run4 = async (resub) => {
    const mkTok = () => mint('u1');
    const c = io(A.url, { auth: (cb) => mkTok().then((token) => cb({ token })), transports: ['websocket'] });
    const ev = []; const t0 = now(); let killedAt = 0;
    c.on('connect', () => { ev.push(['connect', now() - t0]); if (resub) c.emit('subscribe', { areaId: 1 }, () => ev.push(['resubscribed', now() - t0])); });
    c.on('disconnect', (r) => ev.push(['disconnect:' + r, now() - t0]));
    c.on('connect_error', (e) => ev.push(['connect_error:' + e.message, now() - t0]));
    const got = collect(c);
    await new Promise((r) => c.once('connect', r)); await sub(c, 1);
    await A.emit('area:1', { id: 'pre' }); await sleep(200);
    const pre = got.length;
    killedAt = now(); await A.kill('SIGKILL'); // crash
    await sleep(1000);
    const A2 = startServer({ impl, adapter, port: base, instance: 'A' }); await A2.healthy(); const upAt = now();
    const reconnectedAt = await new Promise((r) => { if (c.connected) return r(now()); c.once('connect', () => r(now())); setTimeout(() => r(null), 20000); });
    await sleep(500);
    await A2.emit('area:1', { id: 'post' }); await sleep(400);
    const out = { client_options: 'default reconnection, auth as function', resubscribe_in_connect_handler: resub, reconnect_ms_after_kill: reconnectedAt && +(reconnectedAt - killedAt).toFixed(0), reconnect_ms_after_server_up: reconnectedAt && +(reconnectedAt - upAt).toFixed(0), msgs_before: pre, msgs_after_restart: got.length - pre, events: ev.map(([n, t]) => [n, +t.toFixed(0)]) };
    c.close(); return [out, A2];
  };
  let A2; let r;
  [r, A2] = await run4(false); t4.without_resubscribe = r;
  await A2.kill('SIGKILL'); A = startServer({ impl, adapter, port: base, instance: 'A' }); await A.healthy();
  [r, A2] = await run4(true); t4.with_resubscribe = r;
  await A2.kill('SIGKILL');
  rec('4_restart', t4);

  // ---- 4b token expiry: live connection past exp, and reconnect with static vs function auth
  const A3 = startServer({ impl, adapter, port: base, instance: 'A' }); await A3.healthy();
  const short = await mint('u1', { ttl: 3 });
  const live = (await connect(A3.url, { token: short })).socket; await sub(live, 1); const lg = collect(live);
  await sleep(4500); await A3.emit('area:1', { id: 'after_exp' }); await sleep(300);
  const t4b = { connected_after_exp: live.connected, received_after_exp: lg.length };
  live.close();
  // static auth object with an expiring token: after restart the reconnect uses the old token
  const st = io(A3.url, { auth: { token: await mint('u1', { ttl: 3 }) }, transports: ['websocket'] }); const stEv = [];
  st.on('connect', () => stEv.push('connect')); st.on('connect_error', (e) => stEv.push('connect_error:' + e.message));
  await sleep(500); await A3.kill('SIGKILL'); await sleep(3500);
  const A4 = startServer({ impl, adapter, port: base, instance: 'A' }); await A4.healthy(); await sleep(7000);
  t4b.static_auth_expired_token_after_restart = stEv; t4b.static_auth_connected_at_end = st.connected; st.close();
  rec('4b_token_expiry', t4b);
  await A4.kill('SIGKILL');
} catch (e) { console.log('ERROR', e.stack); res.error = String(e.stack); } finally {
  for (const s of [A, B]) { try { s.proc.kill('SIGKILL'); } catch {} }
  res.load_after = load();
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(res, null, 2));
  process.exit(0);
}
