// usage: node q2b.ts <variant> <plain|tx|txImmediate> [runs]
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { Queue } from "bullmq";
import Database from "better-sqlite3";
import { fresh } from "./lib.ts";
const [V, SHAPE, runs = "5"] = process.argv.slice(2);
const PORT = readFileSync(`${import.meta.dirname}/../redis.port`, "utf8").trim();
for (let run = 1; run <= +runs; run++) {
  const DBF = fresh(`q2b-${V}-${SHAPE}`);
  const db = new Database(DBF);
  for (let i = 0; i < 10; i++) db.prepare("INSERT INTO Task (id,counter) VALUES (?,0)").run(`t${i}`);
  // Prisma's own text format for lockedUntil/createdAt
  const past = new Date(Date.now() - 1000).toISOString().replace("Z", "+00:00");
  for (let i = 0; i < 200; i++) db.prepare("INSERT INTO OutboxEvent (id,eventId,eventType,eventKey,ownerId,payload,lockedUntil,createdAt) VALUES (?,?,?,?,?,?,?,?)").run(`r${i}`, `e${i}`, "t", `k${i}`, "o", "{}", past, past);
  const queue = new Queue("fan-out-event", { connection: { host: "127.0.0.1", port: +PORT } });
  await queue.obliterate({ force: true });
  const kids = [0, 1].map((IDX) => {
    const c = spawn(process.execPath, ["relay.ts"], { cwd: import.meta.dirname, env: { ...process.env, V, SHAPE, DBF, PORT, IDX: String(IDX) }, stdio: ["pipe", "pipe", "inherit"] });
    let out = "", ready!: () => void;
    const isReady = new Promise<void>((r) => (ready = r));
    c.stdout.on("data", (d) => { out += d; if (out.includes("READY")) ready(); });
    const done = new Promise<any>((r) => c.on("exit", (code) => { const l = out.split("\n").find((x) => x.startsWith("RESULT ")); r(l ? JSON.parse(l.slice(7)) : { crash: code, claims: [] }); }));
    return { c, isReady, done };
  });
  await Promise.all(kids.map((k) => k.isReady));
  const t = Date.now();
  kids.forEach((k) => k.c.stdin.write("go\n"));
  const res = await Promise.all(kids.map((k) => k.done));
  const total = Date.now() - t;
  const all = res.flatMap((r) => r.claims);
  const sum = (db.prepare("SELECT sum(counter) s FROM Task").get() as any).s;
  const pending = (db.prepare("SELECT count(*) s FROM OutboxEvent WHERE status='pending'").get() as any).s;
  const merge = (k: string) => res.reduce((a, r) => { for (const [e, n] of Object.entries(r[k] ?? {})) a[e] = (a[e] ?? 0) + (n as number); return a; }, {} as any);
  const s = (f: string) => res.reduce((a, r) => a + (r[f] ?? 0), 0);
  console.log(JSON.stringify({ V, SHAPE, run, claims: all.length, unique: new Set(all).size, perProc: res.map((r) => r.claims.length), pending, jobs: (await queue.getJobCounts()).waiting,
    updOk: s("updOk"), updFail: s("updFail"), persisted: sum, lost: s("updOk") - sum, updDuringDrain: res.map((r) => r.updDuringDrain), drainMs: res.map((r) => r.drainMs), totalMs: total, adapterErrors: merge("adapterErrors"), crash: res.filter((r) => r.crash !== undefined).length }));
  if (run === 1) console.log("  errors:", JSON.stringify(merge("errors")).slice(0, 900), "pragmas:", JSON.stringify(res[0].pragmas));
  await queue.close(); db.close();
}
process.exit(0);
