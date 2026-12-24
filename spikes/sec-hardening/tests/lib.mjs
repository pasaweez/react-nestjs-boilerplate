// Small helpers: spawn a Nest server from dist, cookie-jar client. (Client adapted from spikes/better-auth/tests/lib.mjs)
import { spawn } from "node:child_process";
import { copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
export async function startC(env = {}, port = 57590) {
  const db = `data/c-${Date.now()}-${n++}.db`; copyFileSync(path.join(ROOT, "data/c.db"), path.join(ROOT, db)); // empty schema template made by `prisma db push`
  const p = spawn(process.execPath, ["dist/c-app.js"], { cwd: ROOT, env: { ...process.env, PORT: String(port), API_URL: `http://localhost:${port}`, SQLITE_URL: `file:./${db}`, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 200 && !log.includes("ready"); i++) { if (p.exitCode !== null) throw new Error("exit " + log); await sleep(100); }
  if (!log.includes("ready")) throw new Error("start timeout " + log);
  return { base: `http://localhost:${port}`, log: () => log, stop: () => new Promise((r) => { p.once("exit", r); p.kill("SIGTERM"); setTimeout(() => p.kill("SIGKILL"), 3000); }) };
}
export class Client {
  constructor(base, origin = "http://localhost:57599") { this.base = base; this.origin = origin; this.jar = new Map(); }
  cookieHeader() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
  async f(method, p, body, { headers = {}, cookie } = {}) {
    const h = { origin: this.origin, ...headers }; if (body !== undefined) h["content-type"] = "application/json";
    const ck = cookie ?? (this.jar.size ? this.cookieHeader() : ""); if (ck) h.cookie = ck;
    const r = await fetch(this.base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
    const sc = r.headers.getSetCookie();
    for (const c of sc) { const [kv] = c.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/max-age=0/i.test(c) || v === "") this.jar.delete(k); else this.jar.set(k, v); }
    const text = await r.text(); let json; try { json = JSON.parse(text); } catch {}
    return { status: r.status, headers: r.headers, setCookie: sc, json, text };
  }
  get = (p, o) => this.f("GET", p, undefined, o); post = (p, b = {}, o) => this.f("POST", p, b, o);
}
export const uniq = (s = "u") => `${s}${Date.now()}${Math.floor(Math.random() * 1e6)}@example.test`;
export const PW = "correct-horse-battery-1";
