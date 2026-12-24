// Do batch transactions and nested writes leak too? Stagger outsiders by 0..499 microticks so some land mid-transaction.
import { setup } from "./q1.ts";
const { prisma } = await setup("notx-before", "ok");
const ev = (k: string) => ({ eventId: k, eventType: "t", eventKey: k, ownerId: "o", payload: "{}" });
await prisma.user.create({ data: { id: "u0", name: "n", email: "taken@example.test" } });
for (const [label, start] of [
  ["batch $transaction([...])", () => prisma.$transaction([prisma.outboxEvent.create({ data: ev("b1") }), prisma.outboxEvent.create({ data: ev("b1") })])],
  ["nested write", () => prisma.user.create({ data: { id: "u1", name: "n", email: "x@example.test", accounts: { create: [{ id: "a1", accountId: "a", providerId: "p" }, { id: "a1", accountId: "a", providerId: "p" }] } } })],
] as const) {
  await prisma.outboxEvent.deleteMany();
  let reportedOk = 0;
  const failing = start().then(() => "committed", () => "rolled back");
  const outs = Array.from({ length: 500 }, async (_, i) => { for (let j = 0; j < i; j++) await null; await prisma.outboxEvent.create({ data: ev(`o${i}`) }); reportedOk++; });
  const r = await failing; await Promise.all(outs);
  console.log(label, { r, reportedOk, surviving: await prisma.outboxEvent.count({ where: { eventKey: { startsWith: "o" } } }) });
}
await prisma.$disconnect();
