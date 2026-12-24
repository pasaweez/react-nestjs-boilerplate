// ADR-0032: alerts worker -> BullMQ live-push -> api consumer -> Socket.IO room (sharded Redis adapter) on 2 api instances.
// MODE=both: both api instances consume the queue (production-like). MODE=aonly: only A consumes, so every event must cross to B.
import { createRequire } from "node:module";
import { start, stopAll, freshApiDb, apiEnv, PORTS, TOKEN, MONGO, REDIS, Client, pct, load, result } from "./lib.mjs";
const req = createRequire(import.meta.url);
const { io } = req("socket.io-client"); const { Queue } = req("bullmq"); const { Redis } = req("ioredis");
const MODE = process.env.MODE ?? "both", N = Number(process.env.N ?? 500), GAP_MS = Number(process.env.GAP_MS ?? 5);
await new Redis(REDIS).flushall();
const db = freshApiDb("adr0032");
const apiA = await start("apiA", "api", "dist/main.js", apiEnv({ port: PORTS.apiA, instance: "A", db }));
const apiB = await start("apiB", "api", "dist/main.js", apiEnv({ port: PORTS.apiB, instance: "B", db, env: { LIVE_CONSUMER: MODE === "both" ? "1" : "0" } }));
const worker = await start("worker", "alerts", "dist/worker.js", { DATABASE_URL: MONGO, REDIS_URL: REDIS, INTERNAL_TOKEN: TOKEN }, /ready worker/);
const out = { mode: MODE, n: N, gapMs: GAP_MS };
try {
  const c = new Client(`http://localhost:${PORTS.apiA}`); const email = `p${Date.now()}@example.test`;
  const su = await c.post("/api/auth/sign-up/email", { name: "P", email, password: "correct-horse-battery-1" }); const userId = su.json.user.id;
  const si = await c.post("/api/auth/sign-in/email", { email, password: "correct-horse-battery-1" }); const token = si.headers.get("set-auth-token"); if (!token) throw new Error("no bearer token " + si.text);
  const sock = io(`http://localhost:${PORTS.apiB}`, { transports: ["websocket"], auth: { token } }); // client on instance B
  await new Promise((res, rej) => { sock.once("ready", res); sock.once("connect_error", (e) => rej(new Error("connect_error " + e.message))); setTimeout(() => rej(new Error("no ready")), 8000); });
  const bad = io(`http://localhost:${PORTS.apiB}`, { transports: ["websocket"], auth: { token: "nope" } }); out.badTokenRejected = await new Promise((res) => { bad.once("connect_error", (e) => res(e.message)); bad.once("connect", () => res("CONNECTED")); }); bad.close();
  const run = `r${Date.now()}`; const got = new Map(); let dups = 0; const lat = [], latFromEnqueue = []; const via = { A: 0, B: 0 }; const enq = new Map();
  sock.on("alert", (e) => { const now = Date.now(); if (got.has(e.id)) { dups++; return; } got.set(e.id, e); lat.push(now - e.sentAt); latFromEnqueue.push(now - enq.get(e.seq)); via[e.consumedBy]++; });
  const q = new Queue("evaluate-rules", { connection: new Redis(REDIS, { maxRetriesPerRequest: null }) });
  const load0 = load(); const t0 = Date.now();
  for (let i = 0; i < N; i++) { enq.set(i, Date.now()); await q.add("e", { userId, seq: i, run }, { removeOnComplete: true }); if (GAP_MS) await new Promise((r) => setTimeout(r, GAP_MS)); }
  const deadline = Date.now() + 30000; while (got.size < N && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 1500)); // wait for stragglers and duplicates
  const missing = []; for (let i = 0; i < N; i++) if (!got.has(`${run}-${i}`)) missing.push(i);
  const other = new Redis(REDIS); // mongo row count: events written in same flow
  const { MongoClient } = req("mongodb"); const mc = await MongoClient.connect(MONGO); const events = await mc.db("alerts").collection("AlertEvent").countDocuments({ run }); await mc.close();
  Object.assign(out, { received: got.size, lost: missing.length, missingFirst: missing.slice(0, 10), duplicates: dups, consumedBy: via, mongoAlertEvents: events, totalMs: Date.now() - t0,
    latencyMs_workerEnqueueToBrowser: { p50: pct(lat, 0.5), p99: pct(lat, 0.99), max: Math.max(...lat) }, latencyMs_evaluateEnqueueToBrowser: { p50: pct(latFromEnqueue, 0.5), p99: pct(latFromEnqueue, 0.99) }, loadBefore: load0, loadAfter: load() });
  sock.close(); await q.close(); other.disconnect();
} finally { await stopAll(); }
out.errors = [apiA.log(), apiB.log(), worker.log()].join("\n").split("\n").filter((l) => /rror/.test(l)).slice(0, 8);
result(`adr0032-${MODE}`, out); console.log(JSON.stringify(out, null, 1)); process.exit(0);
