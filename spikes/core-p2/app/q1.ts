// usage: node q1.ts <base|mutex|libsql>
import { setTimeout as sleep } from "node:timers/promises";
import { open, fresh, ev, short, bigint, type Variant } from "./lib.ts";
const variant = process.argv[2] as Variant;
const keep = setInterval(() => {}, 1000);
const file = fresh(`q1-${variant}`);
const { prisma, stats, pragmas, interactive } = await open(variant, file, { detect: false });
console.log(variant, JSON.stringify(await pragmas(), bigint));
const N = 500;
const scenarios: [string, () => Promise<unknown>][] = [
  ["interactive rollback", () => prisma.$transaction(async (t) => { for (let i = 0; i < 10; i++) await t.outboxEvent.create({ data: ev(`in${i}`) }); await sleep(200); throw new Error("rollback"); })],
  ["failing nested write", () => prisma.parent.create({ data: { id: "p", children: { create: [...Array(50).keys(), 0].map((i) => ({ id: `c${i}` })) } } })],
  ["failing batch", () => prisma.$transaction([...[...Array(50).keys()].map((i) => prisma.outboxEvent.create({ data: ev(`in${i}`) })), prisma.outboxEvent.create({ data: ev("in0") })])],
];
for (const [label, start] of scenarios) {
  await prisma.outboxEvent.deleteMany();
  let reportedOk = 0; const errs: Record<string, number> = {};
  let outs: Promise<unknown>[] = [];
  stats.overlap = 0;
  // outside writes are released by the BEGIN of the failing transaction
  const released = new Promise<void>((done) => {
    stats.onBegin = () => {
      stats.onBegin = undefined;
      outs = Array.from({ length: N }, async (_, i) => { for (let j = 0; j < i; j++) await null; await prisma.outboxEvent.create({ data: ev(`o${i}`) }).then(() => reportedOk++, (e) => { errs[short(e)] = (errs[short(e)] ?? 0) + 1; }); });
      done();
    };
  });
  const failing = start().then(() => "committed", () => "rolled back");
  await released;
  const tx = await failing; await Promise.all(outs);
  const surviving = await prisma.outboxEvent.count({ where: { eventKey: { startsWith: "o" } } });
  const leftover = await prisma.outboxEvent.count({ where: { eventKey: { startsWith: "in" } } }) + await prisma.child.count();
  console.log(label, JSON.stringify({ tx, overlap: stats.overlap, reportedOk, surviving, lost: reportedOk - surviving, txRowsLeft: leftover, errs }));
}
// cost: 2000 plain inserts, sequential and all-concurrent, 3 runs
for (const mode of ["sequential", "concurrent"]) {
  const ms: number[] = [];
  for (let r = 0; r < 3; r++) {
    await prisma.outboxEvent.deleteMany();
    const t = performance.now();
    if (mode === "sequential") for (let i = 0; i < 2000; i++) await prisma.outboxEvent.create({ data: ev(`s${i}`) });
    else await Promise.all(Array.from({ length: 2000 }, (_, i) => prisma.outboxEvent.create({ data: ev(`s${i}`) })));
    ms.push(Math.round(performance.now() - t));
  }
  console.log("2000 inserts", mode, "ms", JSON.stringify(ms), "rows", await prisma.outboxEvent.count());
}
clearInterval(keep); await prisma.$disconnect(); process.exit(0);
