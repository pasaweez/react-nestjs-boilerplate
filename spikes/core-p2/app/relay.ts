// one api process: relay drain loop + its share of the task updates. env: V, DBF, SHAPE, PORT, IDX
import { setTimeout as sleep } from "node:timers/promises";
import { Queue } from "bullmq";
import { open, short, bigint } from "./lib.ts";
import { claim } from "./claim.ts";
const { V, DBF, SHAPE, PORT, IDX } = process.env as any;
const { prisma, stats, interactive, pragmas } = await open(V, DBF, { immediate: SHAPE === "txImmediate", lockFirst: SHAPE === "txLockFirst" });
const queue = new Queue("fan-out-event", { connection: { host: "127.0.0.1", port: +PORT } });
await queue.waitUntilReady();
console.log("READY");
await new Promise((r) => process.stdin.once("data", r));
const claims: string[] = [], errors: Record<string, number> = {};
const note = (where: string) => (e: any) => { const k = `${where} ${short(e).slice(0, 200)}`; errors[k] = (errors[k] ?? 0) + 1; };
let draining = true, updOk = 0, updFail = 0, updDuringDrain = 0;
const t0 = Date.now();
async function relay() {
  for (;;) {
    if (Date.now() - t0 > 40000) break;
    let row;
    try { row = await claim(prisma); } catch (e) { note("claim")(e); await sleep(10); continue; }
    if (!row) {
      if ((await prisma.outboxEvent.count({ where: { status: "pending" } }).catch(() => 1)) === 0) break;
      await sleep(50); continue;
    }
    claims.push(row.eventId);
    await queue.add("fan-out-event", { eventId: row.eventId }, { jobId: row.eventId });
    await prisma.outboxEvent.update({ where: { id: row.id }, data: { status: "handed_off", handedOffAt: new Date() } }).catch(note("mark"));
  }
  draining = false;
}
async function updates(loop: number) {
  for (let i = 0; i < 50; i++) {
    const id = `t${(loop + i) % 10}`;
    try {
      if (SHAPE === "plain") await prisma.task.update({ where: { id }, data: { counter: { increment: 1 } } });
      else await interactive(async (tx) => { const t = await tx.task.findUnique({ where: { id } }); await tx.task.update({ where: { id }, data: { counter: t.counter + 1 } }); });
      updOk++; if (draining) updDuringDrain++;
    } catch (e) { updFail++; note("update")(e); }
    await sleep(3);
  }
}
let drainMs = 0;
await Promise.all([relay().then(() => (drainMs = Date.now() - t0)), ...[0, 1, 2, 3, 4].map(updates)]);
console.log("RESULT " + JSON.stringify({ idx: +IDX, claims, updOk, updFail, updDuringDrain, drainMs, ms: Date.now() - t0, adapterErrors: stats.errors, errors, pragmas: await pragmas() }, bigint));
await queue.close(); await prisma.$disconnect(); process.exit(0);
