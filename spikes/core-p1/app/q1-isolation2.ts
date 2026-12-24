import { setup } from "./q1.ts";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/client.ts";
const { prisma } = await setup("notx-after", "ok");
const ev = (k: string) => ({ eventId: k, eventType: "t", eventKey: k, ownerId: "o", payload: "{}" });
const keys = async () => (await prisma.outboxEvent.findMany()).map((r) => r.eventKey);

// 1. batch $transaction([...]) that fails on its last statement, with outsiders fired alongside
let okOutside = 0;
const batch = prisma.$transaction([prisma.outboxEvent.create({ data: ev("b1") }), prisma.outboxEvent.create({ data: ev("b2") }), prisma.outboxEvent.create({ data: ev("b1") })]).catch(() => "rolled back");
const outs = Array.from({ length: 20 }, async (_, i) => { for (let j = 0; j < i; j++) await null; await prisma.outboxEvent.create({ data: ev(`o${i}`) }); okOutside++; });
const b = await batch; await Promise.all(outs);
console.log("batch:", { batch: b, outsidersReportedOK: okOutside, rowsSurviving: (await keys()).length });

// 2. a second PrismaClient (own connection) writes while the first holds an interactive tx that has written
await prisma.outboxEvent.deleteMany();
const file = `${import.meta.dirname}/data/notx-after-ok.db`;
const other = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${file}` }) });
await other.outboxEvent.count();
const tx = prisma.$transaction(async (t) => { await t.outboxEvent.create({ data: ev("inside") }); await new Promise((r) => setTimeout(r, 200)); throw new Error("rollback"); }).catch((e) => e.message);
await new Promise((r) => setTimeout(r, 50));
const t0 = Date.now(); let second: string;
try { await other.outboxEvent.create({ data: ev("second-client") }); second = "OK"; } catch (e: any) { second = String(e.message).replace(/\s+/g, " ").slice(-80); }
console.log("second client:", { second, blockedMs: Date.now() - t0, tx: await tx, rows: await keys() });
await other.$disconnect(); await prisma.$disconnect();
