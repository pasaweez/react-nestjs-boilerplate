// libsql: does busy_timeout survive a transaction?
import { open, fresh, bigint } from "./lib.ts";
for (const v of ["base", "libsql"] as const) {
  const { prisma, pragmas } = await open(v, fresh(`b-${v}`));
  const before = (await pragmas()).busy;
  await prisma.$transaction(async (t) => { await t.task.count(); });
  console.log(v, JSON.stringify({ before, afterOneTx: (await pragmas()).busy }, bigint));
  await prisma.$disconnect();
}
process.exit(0);
