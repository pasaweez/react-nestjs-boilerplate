// usage: node q1-misuse.ts <variant> <case>. One case per process so a wedged connection does not leak into the next.
import { setTimeout as sleep } from "node:timers/promises";
import { open, fresh, ev, short, type Variant } from "./lib.ts";
const [variant, c] = process.argv.slice(2) as [Variant, string];
const keep = process.env.NO_KEEPALIVE ? undefined : setInterval(() => {}, 1000);
const file = fresh(`m-${variant}-${c}`);
const detect = c.startsWith("detect");
const lockTimeoutMs = c.startsWith("locktimeout") ? 2000 : undefined;
const { prisma, stats, interactive } = await open(variant, file, { detect, lockTimeoutMs });
const t0 = Date.now();
const out: any = { variant, c };
process.on("exit", () => console.log(JSON.stringify({ ...out, ms: Date.now() - t0, rollbacks: stats.rollbacks, commits: stats.commits })));
const watchdog = setTimeout(() => { out.result = "STILL HUNG after 8 s"; process.exit(0); }, 8000);
if (process.env.NO_KEEPALIVE) watchdog.unref();
const run = async (f: () => Promise<any>) => f().then((v) => `ok ${v ?? ""}`.trim(), short);
const plain = () => run(async () => { await prisma.outboxEvent.create({ data: ev("after" + Math.random()) }); });
const next = () => run(() => prisma.$transaction(async (t) => { await t.task.count(); }));
const opts = { timeout: 1000 };

if (c === "outer-read" || c === "detect-read" || c === "locktimeout-read")
  out.result = await run(() => interactive(async () => { await prisma.outboxEvent.count(); }, opts));
if (c === "detect-write")
  out.result = await run(() => interactive(async (tx) => { await tx.outboxEvent.create({ data: ev("in") }); await prisma.outboxEvent.create({ data: ev("outer") }); }, opts));
if (c === "detect-batch") out.result = await run(() => interactive(async () => { await prisma.$transaction([prisma.task.count()]); }, opts));
if (c === "detect-nested") out.result = await run(() => interactive(async () => { await prisma.parent.create({ data: { id: "p", children: { create: [{ id: "c" }] } } }); }, opts));
if (c === "detect-ok") {
  // no false positive: tx.* calls (nested write included) plus 200 outer reads and writes from other "requests" during the tx
  let others: Promise<any>[] = [];
  stats.onBegin = () => { stats.onBegin = undefined; others = Array.from({ length: 200 }, async (_, i) => { await sleep(i % 20); await prisma.outboxEvent.create({ data: ev(`o${i}`) }); await prisma.task.findUnique({ where: { id: "x" } }); }); };
  out.result = await run(() => interactive(async (tx) => { for (let i = 0; i < 20; i++) { await tx.task.findUnique({ where: { id: "x" } }); await sleep(2); } await tx.parent.create({ data: { id: "p", children: { create: [{ id: "c" }] } } }); }));
  out.others = (await Promise.allSettled(others)).filter((r) => r.status === "rejected").map((r: any) => short(r.reason)).slice(0, 2);
  out.outsideRows = await prisma.outboxEvent.count();
}
if (c === "tx-timeout") out.result = await run(() => interactive(async (tx) => { await sleep(1500); await tx.task.count(); }, { timeout: 500 }));
if (c === "maxwait") {
  const holder = run(() => interactive(async () => { await sleep(1500); }));
  await sleep(50);
  out.waiter = await run(() => prisma.$transaction(async (t) => { await t.task.count(); }, { maxWait: 300 }));
  out.holder = await holder;
  out.result = "see waiter";
}
out.plainAfter = await plain();
out.txAfter = await next();
out.rows = await prisma.outboxEvent.count();
clearTimeout(watchdog); clearInterval(keep);
process.exit(0);
