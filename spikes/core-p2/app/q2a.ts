import { setTimeout as sleep } from "node:timers/promises";
import Database from "better-sqlite3";
import { open, fresh, ev, bigint, type Variant } from "./lib.ts";
import { claim } from "./claim.ts";
for (const v of ["base", "mutex", "fix", "libsql"] as Variant[]) {
  const file = fresh(`q2a-${v}`);
  const { prisma } = await open(v, file);
  const raw = new Database(file);
  await prisma.outboxEvent.create({ data: ev("prisma-default") });
  raw.exec("INSERT INTO OutboxEvent (id,eventId,eventType,eventKey,ownerId,payload) VALUES ('r','db-default','t','db-default','o','{}')");
  console.log(v, "stored:", JSON.stringify(raw.prepare("SELECT eventId, lockedUntil FROM OutboxEvent").all()));
  await sleep(20);
  const got: string[] = []; let r;
  while ((r = await claim(prisma))) got.push(r.eventId);
  console.log(v, "claimed:", got.join(","), "| again at once:", (await claim(prisma))?.eventId ?? "none");
  console.log(v, "leases:", JSON.stringify(raw.prepare("SELECT eventId, lockedUntil FROM OutboxEvent").all()));
  if (v === "base" || v === "fix") {
    await sleep(4500); const early = (await claim(prisma))?.eventId ?? "none";
    await sleep(700); const late = (await claim(prisma))?.eventId ?? "none";
    console.log(v, "after 4.5 s:", early, "| after 5.2 s:", late);
    // NULL: the column is NOT NULL, so use a nullable copy of the table
    raw.exec("CREATE TABLE N (id TEXT, status TEXT, lockedUntil DATETIME); INSERT INTO N VALUES ('n','pending',NULL)");
    const n: any = await prisma.$queryRaw`UPDATE N SET lockedUntil = ${new Date()} WHERE id = (SELECT id FROM N WHERE status = 'pending' AND lockedUntil < ${new Date()} LIMIT 1) RETURNING *`;
    let notNull = "accepted"; try { raw.exec("UPDATE OutboxEvent SET lockedUntil = NULL"); } catch (e: any) { notNull = e.message; }
    console.log(v, "NULL row claimed rows:", n.length, "| NULL into real column:", notNull);
    // hazard: a lease written with SQLite datetime() (not by Prisma)
    raw.exec("UPDATE OutboxEvent SET lockedUntil = datetime('now','+1 hour') WHERE eventId='db-default'; UPDATE OutboxEvent SET status='handed_off' WHERE eventId<>'db-default'");
    console.log(v, "row leased +1 h by SQL datetime():", (await claim(prisma))?.eventId ?? "not claimed");
  }
  raw.close(); await prisma.$disconnect();
}
process.exit(0);
