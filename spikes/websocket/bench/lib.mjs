import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import { SignJWT, generateKeyPair, exportSPKI, exportPKCS8, importPKCS8 } from 'jose';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..');
export const ISS = 'https://api.quakewatch.test', AUD = 'quakewatch-api';
export const REDIS_URL = 'redis://127.0.0.1:56700';
const KEYS = path.join(ROOT, 'keys');
export const PUBKEY_FILE = path.join(KEYS, 'pub.pem');

let priv;
export async function ensureKeys() {
  if (!fs.existsSync(PUBKEY_FILE)) {
    fs.mkdirSync(KEYS, { recursive: true });
    const { publicKey, privateKey } = await generateKeyPair('RS256', { modulusLength: 2048, extractable: true });
    fs.writeFileSync(PUBKEY_FILE, await exportSPKI(publicKey));
    fs.writeFileSync(path.join(KEYS, 'priv.pem'), await exportPKCS8(privateKey));
  }
  priv = await importPKCS8(fs.readFileSync(path.join(KEYS, 'priv.pem'), 'utf8'), 'RS256');
}
export const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
// mint an access token; opts override claims to build bad tokens
export async function mint(sub = 'u1', { ttl = 900, iss = ISS, aud = AUD, typ = 'at+jwt', noExp = false, now = Math.floor(Date.now() / 1000) } = {}) {
  const j = new SignJWT({}).setProtectedHeader({ alg: 'RS256', typ }).setSubject(sub).setIssuer(iss).setAudience(aud).setIssuedAt(now);
  if (!noExp) j.setExpirationTime(now + ttl);
  return j.sign(priv);
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const redisCli = (...a) => execFileSync('docker', ['exec', 'ws-redis', 'redis-cli', ...a]).toString().trim();
export const flushRedis = () => redisCli('FLUSHALL');

const NODE = process.execPath;
export const portOpen = (port) => new Promise((r) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); r(true); }); c.on('error', () => r(false)); });
const spawned = new Set();
export function killAll() { for (const p of spawned) { try { p.kill('SIGKILL'); } catch {} } }
process.on('exit', killAll);
export function startServer({ impl, adapter, port, instance, recovery = false }) {
  const env = { ...process.env, PORT: String(port), ADAPTER: adapter, INSTANCE: instance, REDIS_URL, PUBKEY_FILE, ...(recovery ? { RECOVERY: '1' } : {}) };
  const [cmd, args] = impl === 'ts' ? [NODE, [path.join(ROOT, 'ts/server.mjs')]] : [path.join(ROOT, 'go/ws-go'), []];
  const proc = spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  spawned.add(proc);
  let log = ''; proc.stdout.on('data', (d) => (log += d)); proc.stderr.on('data', (d) => (log += d));
  const s = { impl, adapter, port, instance, proc, pid: proc.pid, url: `http://127.0.0.1:${port}`, get log() { return log; },
    exited: new Promise((r) => proc.on('exit', r)),
    async healthy(timeout = 15000) { const t = Date.now(); while (Date.now() - t < timeout) { if (proc.exitCode !== null) throw new Error(`server ${instance} exited early (port in use?): ${log}`); try { const r = await fetch(`${s.url}/health`); if (r.ok) { const h = await r.json(); if (h.pid !== proc.pid) throw new Error(`port ${port} answered by pid ${h.pid}, not our ${proc.pid} (stale server)`); return h; } } catch {} await sleep(50); } throw new Error(`server ${instance} not healthy: ${log}`); },
    async kill(sig = 'SIGKILL') { proc.kill(sig); await s.exited; },
    async emit(room, payload = {}, event = 'quake.new') { await fetch(`${s.url}/emit`, { method: 'POST', body: JSON.stringify({ room, event, payload }) }); },
  };
  return s;
}
export const load = () => os.loadavg().map((x) => +x.toFixed(2));
export const pct = (arr, p) => { if (!arr.length) return null; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.ceil((p / 100) * a.length) - 1))]; };
export const now = () => performance.timeOrigin + performance.now();

// Readiness: adapters subscribe to Redis asynchronously after listen(). Probe until a message emitted on B reaches a client on A and vice versa.
export async function crossReady(io, A, B, token, timeout = 20000) {
  const t0 = Date.now(); let got = 0;
  const mk = (srv) => new Promise((r) => { const c = io(srv.url, { auth: { token }, transports: ['websocket'] }); c.on('connect', () => c.emit('subscribe', { areaId: 999 }, () => r(c))); });
  const ca = await mk(A), cb = await mk(B); ca.on('quake.new', (p) => { if (p.from === 'B') got |= 1; }); cb.on('quake.new', (p) => { if (p.from === 'A') got |= 2; });
  while (got !== 3 && Date.now() - t0 < timeout) { await B.emit('area:999', {}); await A.emit('area:999', {}); await sleep(100); }
  ca.close(); cb.close(); await sleep(200);
  return got === 3 ? Date.now() - t0 : null;
}

export const freePorts = async (n) => { const out = []; while (out.length < n) { const p = 56740 + Math.floor(Math.random() * 59); if (!out.includes(p) && !(await portOpen(p))) out.push(p); } return out; };
