// one relay pass. env: DBF, PORT, Q, REMOVE=1 (removeOnComplete), PAUSE=1 (stop between add and mark)
import { Queue } from "bullmq";
import { open } from "./lib.ts";
import { claim } from "./claim.ts";
const { DBF, PORT, Q, REMOVE, PAUSE } = process.env as any;
const { prisma } = await open("mutex", DBF);
const queue = new Queue(Q, { connection: { host: "127.0.0.1", port: +PORT } });
const row = await claim(prisma);
if (!row) console.log("NOTHING claimable");
else {
  const job = await queue.add("fan-out-event", { eventId: row.eventId }, { jobId: row.eventId, removeOnComplete: !!REMOVE });
  console.log("ADDED " + job.id);
  if (PAUSE) await new Promise((r) => setTimeout(r, 60000));
  await prisma.outboxEvent.update({ where: { id: row.id }, data: { status: "handed_off", handedOffAt: new Date() } });
  console.log("MARKED");
}
await queue.close(); await prisma.$disconnect(); process.exit(0);
