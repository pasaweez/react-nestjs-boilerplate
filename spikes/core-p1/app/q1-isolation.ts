// Does a query on the OUTER client, issued while a transaction is open, get rolled back with it?
import { setup } from "./q1.ts";
import { setTimeout as sleep } from "node:timers/promises";
const { prisma } = await setup("notx-before", "ok");
const ev = (k: string) => ({ eventId: k, eventType: "t", eventKey: k, ownerId: "o", payload: "{}" });
let outsider = "pending";
const tx = prisma.$transaction(async (t) => { await t.outboxEvent.create({ data: ev("inside") }); await sleep(200); throw new Error("rollback"); }).catch((e) => e.message);
await sleep(50);
const t0 = Date.now();
await prisma.outboxEvent.create({ data: ev("outside") }).then(() => (outsider = `resolved OK after ${Date.now() - t0}ms`), (e) => (outsider = e.message));
console.log({ tx: await tx, outsider, rowsAfter: (await prisma.outboxEvent.findMany()).map((r) => r.eventKey) });
await prisma.$disconnect();
