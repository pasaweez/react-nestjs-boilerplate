// detection as a client extension: it runs in the caller's context, before Prisma batches findUnique
import { setTimeout as sleep } from "node:timers/promises";
import { open, fresh, als, short, ev } from "./lib.ts";
const keep = setInterval(() => {}, 1000);
const { prisma: base } = await open("mutex", fresh("q3-ext"), { lockFirst: true, commitGuard: true });
const guarded = base.$extends({ query: { $allOperations: ({ args, query }: any) => { if (als.getStore()?.open) throw new Error("OUTER_CLIENT_IN_TX"); return query(args); } } });
const interactive = (cb: any, o?: any) => base.$transaction((tx) => { const s = { open: true }; return als.run(s, async () => { try { return await cb(tx); } finally { s.open = false; } }); }, o);
const res = (p: Promise<any>) => p.then(() => "allowed", (e) => (String(e.message).includes("OUTER_CLIENT_IN_TX") ? "OUTER_CLIENT_IN_TX" : short(e).slice(-90)));
const find = () => res(guarded.task.findUnique({ where: { id: "x" } }));
for (const order of ["outside-first", "inside-first"]) {
  let go!: () => void; const gate = new Promise<void>((r) => (go = r));
  let entered!: () => void; const inTx = new Promise<void>((r) => (entered = r));
  let inner: any, outer: any;
  const tx = res(interactive(async () => { entered(); await gate; inner = find(); await inner; }, { timeout: 1000 }));
  await inTx;
  if (order === "outside-first") { outer = find(); go(); } else { go(); queueMicrotask(() => queueMicrotask(() => (outer = find()))); }
  await sleep(50); await tx;
  console.log(order, JSON.stringify({ inside: await inner, outside: await outer }));
}
for (const [name, f] of [["create", () => guarded.outboxEvent.create({ data: ev("a") })], ["$queryRaw", () => guarded.$queryRaw`SELECT 1`], ["batch", () => guarded.$transaction([guarded.task.count()])], ["nested", () => guarded.parent.create({ data: { id: "p", children: { create: [{ id: "c" }] } } })]] as const)
  console.log("outer", name, await res(interactive(async () => { await f(); }, { timeout: 1000 })));
console.log("tx.* only (incl. nested, raw):", await res(interactive(async (tx: any) => { await tx.task.findUnique({ where: { id: "x" } }); await tx.parent.create({ data: { id: "p2", children: { create: [{ id: "c2" }] } } }); await tx.$queryRaw`SELECT 1`; })));
clearInterval(keep); process.exit(0);
