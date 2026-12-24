// Process launcher + helpers. Servers run from the production-like deploy dirs ($TMPDIR/ts-deploy-*), never from the workspace.
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
export const TMP = process.env.TMPDIR ?? os.tmpdir();
export const RAW = path.resolve(new URL("../results/raw", import.meta.url).pathname);
export const PORTS = { redis: 57601, mongo: 57602, apiA: 57611, alerts: 57612, mcp: 57613, apiB: 57614, receiver: 57615 };
export const MONGO = `mongodb://localhost:${PORTS.mongo}/alerts?replicaSet=rs0&directConnection=true`;
export const REDIS = `redis://127.0.0.1:${PORTS.redis}`;
export const TOKEN = "spike-internal-token";
const procs = [];
export async function start(name, app, entry, env = {}, ready = /^ready/m) {
  const p = spawn(process.execPath, [entry], { cwd: path.join(TMP, `ts-deploy-${app}`), env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d));
  fs.mkdirSync(RAW, { recursive: true }); fs.appendFileSync(path.join(RAW, "pids.txt"), `${p.pid} ${name}\n`);
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(`${name} start timeout\n${log}`)), 40000); const i = setInterval(() => { if (ready.test(log)) { clearTimeout(t); clearInterval(i); res(); } if (p.exitCode !== null) { clearTimeout(t); clearInterval(i); rej(new Error(`${name} exited\n${log}`)); } }, 100); });
  const h = { name, proc: p, log: () => log, stop: () => new Promise((r) => { if (p.exitCode !== null) return r(); p.once("exit", r); p.kill("SIGTERM"); setTimeout(() => p.kill("SIGKILL"), 4000); }) };
  procs.push(h); return h;
}
export const stopAll = async () => { await Promise.all(procs.map((p) => p.stop())); };
export function freshApiDb(name) {
  const f = path.join(TMP, `ts-data/${name}.db`); fs.mkdirSync(path.dirname(f), { recursive: true }); for (const s of ["", "-wal", "-shm"]) fs.rmSync(f + s, { force: true });
  execSync(`node_modules/.bin/prisma db push`, { cwd: path.resolve(new URL("../apps/api", import.meta.url).pathname), env: { ...process.env, DATABASE_URL: `file:${f}` }, stdio: "pipe" });
  return `file:${f}`;
}
export const apiEnv = (o) => ({ PORT: String(o.port), INSTANCE: o.instance, API_URL: `http://localhost:${PORTS.apiA}`, MCP_RESOURCE: `http://localhost:${PORTS.mcp}/mcp`, REDIS_URL: REDIS, INTERNAL_TOKEN: TOKEN, DATABASE_URL: o.db, ...(o.env ?? {}) });
export class Client { // cookie jar; Origin = a trusted origin
  constructor(base, origin = "http://localhost:57620") { this.base = base; this.origin = origin; this.jar = new Map(); }
  cookieHeader() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
  async post(p, body = {}) {
    const r = await fetch(this.base + p, { method: "POST", headers: { "content-type": "application/json", origin: this.origin, ...(this.jar.size ? { cookie: this.cookieHeader() } : {}) }, body: JSON.stringify(body), redirect: "manual" });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === "") this.jar.delete(k); else this.jar.set(k, v); }
    const text = await r.text(); let json; try { json = JSON.parse(text); } catch {} return { status: r.status, json, text, headers: r.headers };
  }
}
export const pct = (a, q) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * q))]; };
export const load = () => os.loadavg().map((x) => +x.toFixed(2));
export const result = (name, o) => { const f = path.resolve(new URL(`../results/${name}.json`, import.meta.url).pathname); fs.writeFileSync(f, JSON.stringify({ date: new Date().toISOString(), loadavg: load(), ...o }, null, 1)); };
