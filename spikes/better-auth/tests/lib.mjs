// Shared helpers: spawn a server combo, tiny cookie-jar client, result recorder.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../app");
const require = createRequire(APP + "/package.json");
export const req = (m) => require(m);

export async function startServer({ adapter, db, port, env = {}, mode }) {
  const name = `${adapter}-${db}`;
  const e = { ...process.env, PORT: String(port), ADAPTER: adapter, DB: db, API_URL: `http://localhost:${port}`, SQLITE_URL: `file:./data/${name}.db`,
    MONGO_URL: `mongodb://localhost:57040/ba_${name}?replicaSet=rs0&directConnection=true`, BA_RATE_LIMIT: "0", NEST_LOG: "1", ...(mode ? { MODE: mode } : {}), ...env };
  const p = spawn(process.execPath, ["dist/main.js"], { cwd: APP, env: e, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d));
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("start timeout\n" + log)), 40000); const i = setInterval(() => { if (log.includes("ready ")) { clearTimeout(t); clearInterval(i); res(); } if (p.exitCode !== null) { clearTimeout(t); clearInterval(i); rej(new Error("exited\n" + log)); } }, 100); });
  return { proc: p, base: `http://localhost:${port}`, port, name, log: () => log, stop: () => new Promise((r) => { p.once("exit", r); p.kill("SIGTERM"); setTimeout(() => p.kill("SIGKILL"), 3000); }) };
}

export class Client { // minimal cookie jar
  constructor(base, origin = "http://localhost:57020") { this.base = base; this.origin = origin; this.jar = new Map(); this.bearer = null; }
  cookieHeader() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
  async f(method, p, body, { origin = this.origin, headers = {}, noCookie = false } = {}) {
    const h = { ...headers }; if (origin) h.origin = origin; if (body !== undefined) h["content-type"] = "application/json";
    if (!noCookie && this.jar.size) h.cookie = this.cookieHeader(); if (this.bearer) h.authorization = `Bearer ${this.bearer}`;
    const r = await fetch(this.base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
    const sc = r.headers.getSetCookie();
    for (const c of sc) { const [kv] = c.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/max-age=0/i.test(c) || v === "") this.jar.delete(k); else this.jar.set(k, v); }
    const text = await r.text(); let json; try { json = JSON.parse(text); } catch {}
    return { status: r.status, headers: r.headers, setCookie: sc, json, text };
  }
  get = (p, o) => this.f("GET", p, undefined, o); post = (p, b = {}, o) => this.f("POST", p, b, o);
}
export const sessionCookie = (c) => [...c.jar].find(([k]) => /session_token/.test(k));
export const uniq = (s = "u") => `${s}${Date.now()}${Math.floor(Math.random() * 1e6)}@example.test`;

export function recorder() {
  const rows = [];
  const run = async (name, fn) => { try { const detail = await Promise.race([fn(), new Promise((_, rj) => setTimeout(() => rj(new Error("TIMEOUT 20s")), 20000))]); rows.push({ name, pass: true, detail }); console.log("PASS", name, detail ?? ""); } catch (e) { rows.push({ name, pass: false, error: String(e.message ?? e).slice(0, 600) }); console.log("FAIL", name, String(e.message ?? e).slice(0, 300)); } };
  return { rows, run };
}
export const assert = (c, m) => { if (!c) throw new Error(m); };
export const eq = (a, b, m) => { if (a !== b) throw new Error(`${m ?? "eq"}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

export async function dbHandle(server) { // direct DB access for inspection and expiry tests
  if (server.name.endsWith("sqlite")) { const D = req("better-sqlite3"); const d = new D(path.join(APP, `data/${server.name}.db`)); return { kind: "sqlite", raw: d,
    row: async (t, where) => d.prepare(`SELECT * FROM ${t} WHERE ${Object.keys(where).map((k) => `${k}=@${k}`).join(" AND ")}`).get(where),
    expire: async (token) => d.prepare("UPDATE session SET expiresAt=? WHERE token=?").run(Date.now() - 1000, token), close: () => d.close() }; }
  const { MongoClient } = req("mongodb"); const c = await MongoClient.connect(`mongodb://localhost:57040/?replicaSet=rs0&directConnection=true`); const m = c.db(`ba_${server.name}`);
  return { kind: "mongodb", raw: m, row: async (t, where) => m.collection(t).findOne(where), expire: async (token) => m.collection("session").updateOne({ token }, { $set: { expiresAt: new Date(Date.now() - 1000) } }), close: () => c.close() };
}
