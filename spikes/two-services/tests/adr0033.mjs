// ADR-0033/0025: outbox in alerts (Prisma 6 Mongo), relay in the worker entry, atomic claim, delivery verified by a standardwebhooks receiver.
import http from "node:http";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { start, stopAll, PORTS, TOKEN, MONGO, REDIS, result, load } from "./lib.mjs";
const req = createRequire(import.meta.url);
const { Webhook } = req("standardwebhooks"); const { Queue } = req("bullmq"); const { Redis } = req("ioredis"); const { MongoClient } = req("mongodb");
const secret = "whsec_" + crypto.randomBytes(24).toString("base64");
const hits = new Map(); const verdicts = []; // webhook-id -> count
const receiver = http.createServer(async (rq, rs) => { const ch = []; for await (const c of rq) ch.push(c); const raw = Buffer.concat(ch).toString();
  try { const payload = new Webhook(secret).verify(raw, { "webhook-id": rq.headers["webhook-id"], "webhook-timestamp": rq.headers["webhook-timestamp"], "webhook-signature": rq.headers["webhook-signature"] }); hits.set(rq.headers["webhook-id"], (hits.get(rq.headers["webhook-id"]) ?? 0) + 1); verdicts.push({ ok: true, id: rq.headers["webhook-id"], type: payload.type }); rs.writeHead(200).end("ok"); }
  catch (e) { verdicts.push({ ok: false, err: String(e.message) }); rs.writeHead(401).end(); } });
await new Promise((r) => receiver.listen(PORTS.receiver, "127.0.0.1", r));
const out = {}; const mc = await MongoClient.connect(MONGO); const col = (n) => mc.db("alerts").collection(n);
await Promise.all(["Endpoint", "Outbox", "AlertEvent"].map((n) => col(n).deleteMany({})));
await new Redis(REDIS).flushall();
const env = { DATABASE_URL: MONGO, REDIS_URL: REDIS, INTERNAL_TOKEN: TOKEN, LEASE_MS: "5000", RELAY_POLL_MS: "50" };
const alerts = await start("alerts", "alerts", "dist/main.js", { ...env, PORT: String(PORTS.alerts) }, /ready alerts/);
const w1 = await start("worker1", "alerts", "dist/worker.js", env, /ready worker/);
try {
  const post = (h) => fetch(`http://localhost:${PORTS.alerts}/internal/endpoints`, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ userId: "u1", url: `http://127.0.0.1:${PORTS.receiver}/hook`, secret }) });
  out.alertsHttp = { noToken: (await post({})).status, withToken: (await post({ "x-internal-token": TOKEN })).status, prismaClientLine: alerts.log().trim().split("\n").find((l) => l.startsWith("ready alerts")) };
  const q = new Queue("evaluate-rules", { connection: new Redis(REDIS, { maxRetriesPerRequest: null }) }); const run = `h${Date.now()}`;
  await q.add("e", { userId: "u1", seq: 1, run }); const t0 = Date.now();
  while (hits.size < 1 && Date.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 25));
  await new Promise((r) => setTimeout(r, 500));
  const row = await col("Outbox").findOne({ msgId: new RegExp(`^msg_${run}_1_`) });
  out.happyPath = { deliveredHits: [...hits.values()], verifiedOk: verdicts.filter((v) => v.ok).length, verifiedBad: verdicts.filter((v) => !v.ok).length, deliveryMs: Date.now() - t0, outboxStatus: row?.status, attempts: row?.attempts, eventRows: await col("AlertEvent").countDocuments({ run }), sampleType: verdicts[0]?.type };
  // receiver rejects a tampered body and a wrong secret (sanity that verification is real)
  const wh = new Webhook(secret); const id = "msg_t", ts = new Date(), body = '{"a":1}', sig = wh.sign(id, ts, body); const hdr = { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": String(Math.floor(ts.getTime() / 1000)), "webhook-signature": sig };
  const send = (b, h) => fetch(`http://127.0.0.1:${PORTS.receiver}/hook`, { method: "POST", headers: h, body: b }).then((r) => r.status);
  out.receiverChecks = { valid: await send(body, hdr), tamperedBody: await send('{"a":2}', hdr), wrongSecret: await send(body, { ...hdr, "webhook-signature": new Webhook("whsec_" + Buffer.from("x".repeat(24)).toString("base64")).sign(id, ts, body) }) };
  // extra: a second worker process, 60 events, count duplicate sends (claim with lease)
  const w2 = await start("worker2", "alerts", "dist/worker.js", env, /ready worker/); hits.clear(); verdicts.length = 0; const total = 60; const run2 = `m${Date.now()}`;
  for (let i = 0; i < total; i++) await q.add("e", { userId: "u1", seq: 100 + i, run: run2 });
  const t1 = Date.now(); while (hits.size < total && Date.now() - t1 < 30000) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 1000));
  const sends = [...hits.values()].reduce((a, b) => a + b, 0);
  out.twoWorkers = { events: total, distinctDelivered: hits.size, totalSends: sends, duplicateSends: sends - hits.size, pendingLeft: await col("Outbox").countDocuments({ status: "pending" }), ms: Date.now() - t1 };
  await q.close();
} finally { await stopAll(); await mc.close(); receiver.close(); }
out.errors = [alerts.log(), w1.log()].join("\n").split("\n").filter((l) => /rror/.test(l)).slice(0, 8);
result("adr0033", out); console.log(JSON.stringify(out, null, 1)); process.exit(0);
