// Candidate fix: outside queries wait while a transaction is open.
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/client.ts";
import { copyFileSync } from "node:fs";

function locked(factory: PrismaBetterSqlite3) {
  let tail = Promise.resolve();
  const lock = async () => { const prev = tail; let release!: () => void; tail = new Promise<void>((r) => (release = r)); await prev; return release; };
  const connect = factory.connect.bind(factory);
  factory.connect = async () => {
    const a: any = await connect();
    for (const m of ["queryRaw", "executeRaw"]) { const f = a[m].bind(a); a[m] = async (q: any) => { const done = await lock(); try { return await f(q); } finally { done(); } }; }
    const start = a.startTransaction.bind(a);
    a.startTransaction = async (level: any) => {
      const done = await lock(); const tx = await start(level);
      for (const m of ["commit", "rollback"]) { const f = tx[m].bind(tx); tx[m] = async () => { try { return await f(); } finally { done(); } }; }
      return tx;
    };
    return a;
  };
  return factory;
}
const file = `${import.meta.dirname}/data/lockfix.db`;
copyFileSync(`${import.meta.dirname}/data/base.db`, file);
const prisma = new PrismaClient({ adapter: locked(new PrismaBetterSqlite3({ url: `file:${file}` })) });
const ev = (k: string) => ({ eventId: k, eventType: "t", eventKey: k, ownerId: "o", payload: "{}" });
await prisma.outboxEvent.deleteMany(); await prisma.user.deleteMany();
for (const [label, start] of [
  ["interactive", () => prisma.$transaction(async (t) => { await t.outboxEvent.create({ data: ev("i1") }); await new Promise((r) => setTimeout(r, 100)); throw new Error("x"); })],
  ["nested write", () => prisma.user.create({ data: { id: "u1", name: "n", email: "x@example.test", accounts: { create: [{ id: "a1", accountId: "a", providerId: "p" }, { id: "a1", accountId: "a", providerId: "p" }] } } })],
] as const) {
  await prisma.outboxEvent.deleteMany();
  const failing = start().then(() => "committed", () => "rolled back");
  const outs = Array.from({ length: 500 }, async (_, i) => { for (let j = 0; j < i; j++) await null; await prisma.outboxEvent.create({ data: ev(`o${i}`) }); });
  const r = await failing; await Promise.all(outs);
  console.log(label, { r, surviving: await prisma.outboxEvent.count({ where: { eventKey: { startsWith: "o" } } }), of: 500 });
}
const t0 = Date.now();
const misuse = await prisma.$transaction(async () => { await prisma.outboxEvent.count(); }, { timeout: 1000 }).then(() => "ok", (e) => String(e.message).replace(/\s+/g, " ").slice(-120));
console.log("outer client used inside tx:", { misuse, ms: Date.now() - t0 });
await prisma.$disconnect(); process.exit(0);
