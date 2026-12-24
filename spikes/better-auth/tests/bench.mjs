// Guard latency: 1,000 requests, 16 connections, 5 runs per candidate (after 1 warm-up run), order rotated per run.
import fs from "node:fs"; import os from "node:os"; import { execSync } from "node:child_process";
import { startServer, Client, req, uniq } from "./lib.mjs";
const autocannon = req("autocannon"); const PW = "correct-horse-battery-1"; const RUNS = 5; const CONN = +(process.env.CONN ?? 16);
const adapter = process.argv[2] ?? "fastify";
const cands = [
  { id: "ba-sqlite-cookie-nocache", opts: { adapter, db: "sqlite", port: 57010, env: {} }, mode: "cookie" },
  { id: "ba-sqlite-cookie-cache300", opts: { adapter, db: "sqlite", port: 57011, env: { BA_COOKIE_CACHE: "1" } }, mode: "cookie" },
  { id: "ba-sqlite-bearer", opts: { adapter, db: "sqlite", port: 57012, env: {} }, mode: "bearer" },
  { id: "ba-mongodb-cookie-nocache", opts: { adapter, db: "mongodb", port: 57013, env: {} }, mode: "cookie" },
  { id: "jose-guard", opts: { adapter, db: "sqlite", port: 57014, env: {}, mode: "jose" }, mode: "jose" },
];
const prep = {};
for (const c of cands) {
  const S = await startServer(c.opts); c.S = S;
  if (c.mode === "jose") { const t = await fetch(S.base + "/dev/jose-token").then((r) => r.json()); c.headers = { authorization: `Bearer ${t.token}` }; c.path = "/private/jose"; }
  else { const cl = new Client(S.base); const e = uniq("b"); await cl.post("/api/auth/sign-up/email", { name: "b", email: e, password: PW }); const r = await cl.post("/api/auth/sign-in/email", { email: e, password: PW }); await cl.get("/private/me");
    c.path = "/private/me"; c.headers = c.mode === "bearer" ? { authorization: `Bearer ${r.headers.get("set-auth-token")}` } : { cookie: cl.cookieHeader() }; }
  const chk = await fetch(S.base + c.path, { headers: c.headers }); if (chk.status !== 200) throw new Error(c.id + " guard check " + chk.status);
}
const one = (c) => new Promise((res, rej) => autocannon({ url: c.S.base + c.path, connections: CONN, amount: 1000, headers: c.headers }, (e, r) => (e ? rej(e) : res(r))));
const rss = (S) => Math.round(+execSync(`ps -o rss= -p ${S.proc.pid}`).toString() / 1024);
for (const c of cands) await one(c); // warm-up
const results = Object.fromEntries(cands.map((c) => [c.id, []]));
for (let run = 0; run < RUNS; run++) {
  const order = cands.map((_, i) => cands[(i + run) % cands.length]);
  for (const c of order) { const la0 = os.loadavg()[0]; const r = await one(c); results[c.id].push({ run, p50: r.latency.p50, p97_5: r.latency.p97_5, p99: r.latency.p99, avg: r.latency.average, rps: r.requests.average, non2xx: r.non2xx, errors: r.errors, load1: +la0.toFixed(1) }); }
}
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const summary = Object.fromEntries(cands.map((c) => { const r = results[c.id]; return [c.id, { medianOfRunP50_ms: med(r.map((x) => x.p50)), minRunP50: Math.min(...r.map((x) => x.p50)), maxRunP50: Math.max(...r.map((x) => x.p50)), medianP99_ms: med(r.map((x) => x.p99)), medianRps: med(r.map((x) => x.rps)), non2xx: r.reduce((a, x) => a + x.non2xx, 0), rssMB: rss(c.S) }]; }));
for (const c of cands) await c.S.stop();
const out = { date: new Date().toISOString(), adapter, node: process.version, cpus: os.cpus().length, loadavgEnd: os.loadavg(), runs: RUNS, config: `1000 requests, ${CONN} connections, 1 warm-up run, order rotated`, summary, results };
fs.writeFileSync(new URL(`../results/bench-${adapter}-c${CONN}.json`, import.meta.url), JSON.stringify(out, null, 1)); console.log(JSON.stringify({ summary, loadavgEnd: out.loadavgEnd }, null, 1));
