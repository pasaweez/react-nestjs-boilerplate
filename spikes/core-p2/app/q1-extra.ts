import { open, fresh, ev, short } from "./lib.ts";
const keep = setInterval(() => {}, 1000);
// A: no ALS detection, outer WRITE inside a tx: what happens to that write after the tx times out?
// B: long tx timeout, lock timeout 2 s: does the lock timeout give the error?
for (const [name, o, txOpts] of [["outer-write", {}, { timeout: 1000 }], ["locktimeout-long-tx", { lockTimeoutMs: 2000 }, { timeout: 15000 }]] as const) {
  const { prisma, interactive } = await open("mutex", fresh(`x-${name}`), o);
  const t = Date.now();
  const result = await interactive(async () => { await prisma.outboxEvent.create({ data: ev("outer") }); }, txOpts).then(() => "ok", short);
  await new Promise((r) => setTimeout(r, 100));
  console.log(JSON.stringify({ name, result, ms: Date.now() - t, outerRowsPersisted: await prisma.outboxEvent.count() }));
}
clearInterval(keep); process.exit(0);
