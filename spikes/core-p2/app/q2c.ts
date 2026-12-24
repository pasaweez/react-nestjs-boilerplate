import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { Queue, Worker } from "bullmq";
import Database from "better-sqlite3";
import { fresh } from "./lib.ts";
const PORT = readFileSync(`${import.meta.dirname}/../redis.port`, "utf8").trim();
const connection = { host: "127.0.0.1", port: +PORT };
for (const c of ["job-still-waiting", "job-completed-kept", "job-completed-removed"]) {
  const DBF = fresh(`q2c-${c}`);
  // only the raw connection of this parent process touches the file here
  const sql = <T>(f: (d: any) => T) => { const d = new Database(DBF); try { return f(d); } finally { d.close(); } };
  sql((d) => d.exec("INSERT INTO OutboxEvent (id,eventId,eventType,eventKey,ownerId,payload,lockedUntil) VALUES ('r1','evt-1','t','k','o','{}','2000-01-01T00:00:00.000+00:00')"));
  const Q = `handoff-${c}`;
  const queue = new Queue(Q, { connection }); await queue.obliterate({ force: true });
  let processed = 0, worker: Worker | undefined;
  const startWorker = () => (worker = new Worker(Q, async () => { processed++; }, { connection }));
  const env = { ...process.env, DBF, PORT, Q, REMOVE: c.endsWith("removed") ? "1" : "" };
  const relay = (extra: object) => { const p = spawn(process.execPath, ["handoff-relay.ts"], { cwd: import.meta.dirname, env: { ...env, ...extra }, stdio: ["ignore", "pipe", "inherit"] }); let out = ""; p.stdout.on("data", (d) => (out += d)); return { p, out: () => out.trim().replace(/\n/g, "; "), done: new Promise<string>((r) => p.on("exit", (code, sig) => r(sig ?? String(code)))) }; };
  const state = () => sql((d) => d.prepare("SELECT status, lockedUntil FROM OutboxEvent").get());
  const jobs = async () => ({ counts: await queue.getJobCounts("waiting", "active", "completed"), evt1: (await queue.getJob("evt-1")) ? await (await queue.getJob("evt-1"))!.getState() : "absent" });

  const a = relay({ PAUSE: "1" });
  while (!a.out().includes("ADDED")) await sleep(20);
  const killedAt = Date.now();
  a.p.kill("SIGKILL");
  console.log(c, "A:", a.out(), "exit", await a.done, "row", JSON.stringify(state()), "jobs", JSON.stringify(await jobs()));
  if (c !== "job-still-waiting") { startWorker(); await sleep(500); console.log(c, "worker ran: processed", processed, "jobs", JSON.stringify(await jobs())); }
  const early = relay({}); await early.done;
  console.log(c, "B inside lease:", early.out(), `(${Date.now() - killedAt} ms after kill)`);
  await sleep(Math.max(0, killedAt + 5200 - Date.now()));
  const b = relay({}); await b.done;
  console.log(c, "C after lease:", b.out(), "row", JSON.stringify(state()));
  await sleep(500);
  console.log(c, "after re-add: jobs", JSON.stringify(await jobs()), "processed so far", processed);
  if (!worker) { startWorker(); await sleep(500); console.log(c, "then worker: processed", processed); }
  await worker!.close(); await queue.close();
}
process.exit(0);
