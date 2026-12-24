import Database from "better-sqlite3";
import { setup } from "./q1.ts";
const { auth, prisma } = await setup("trigger-notx", "ok");
await auth.api.signUpEmail({ body: { email: "a@example.test", password: "password-1234", name: "A" } });
await prisma.outboxEvent.create({ data: { eventId: "p", eventType: "by-prisma", eventKey: "p", ownerId: "o", payload: "{}" } });
const raw = new Database(`${import.meta.dirname}/data/trigger-notx-ok.db`);
console.log(raw.prepare("select eventType,eventId,lockedUntil,typeof(lockedUntil) t,createdAt,payload from OutboxEvent").all());
await new Promise((r) => setTimeout(r, 20));
const claimed: any[] = [];
for (let i = 0; i < 3; i++) {
  const now = new Date(), until = new Date(Date.now() + 5000);
  claimed.push(...(await prisma.$queryRaw<any[]>`UPDATE OutboxEvent SET lockedUntil = ${until} WHERE id = (SELECT id FROM OutboxEvent WHERE status = 'pending' AND lockedUntil < ${now} LIMIT 1) RETURNING eventType, lockedUntil`));
}
console.log("claimed:", claimed);
console.log(raw.prepare("select eventType,lockedUntil,typeof(lockedUntil) t from OutboxEvent").all());
await prisma.$disconnect();
