// What Better Auth's prismaAdapter does with each form of client.$transaction (consumeOne / incrementOne with a non-id where).
import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { createDb, stats } from "./db.ts";
import { fresh, rows, short } from "./lib.ts";
for (const txProp of ["throws", "hidden"] as const) {
  const file = fresh(`txprop-${txProp}`);
  const db = createDb(file, { lock: true, txProp });
  const auth = betterAuth({ baseURL: "http://localhost:3000", secret: "p4-secret-p4-secret-p4-secret-0123456789",
    plugins: [twoFactor()], database: prismaAdapter(db.client, { provider: "sqlite", transaction: false }), logger: { disabled: true } });
  const ctx: any = await auth.$context;
  const out: any = { txProp };
  const seed = () => ctx.adapter.create({ model: "verification", data: { identifier: "k", value: "0", expiresAt: new Date(Date.now() + 60000), createdAt: new Date(), updatedAt: new Date() } });
  const tally = async (p: Promise<any>[]) => { const r = await Promise.allSettled(p); const e = r.filter((x) => x.status === "rejected") as any[]; return { winners: r.filter((x: any) => x.status === "fulfilled" && x.value).length, rejected: e.length, firstError: e[0] ? short(e[0].reason) : null }; };
  await seed();
  out.consumeOne50 = await tally(Array.from({ length: 50 }, () => ctx.adapter.consumeOne({ model: "verification", where: [{ field: "identifier", value: "k" }] })));
  await seed();
  // non-id where: at most 5 increments may pass the guard failedVerificationCount < 5
  await ctx.adapter.create({ model: "user", data: { id: "u1", name: "n", email: "n@example.test", emailVerified: false, createdAt: new Date(), updatedAt: new Date() }, forceAllowId: true });
  await ctx.adapter.create({ model: "twoFactor", data: { secret: "s", backupCodes: "[]", userId: "u1", failedVerificationCount: 0 } });
  out.incrementOne50 = await tally(Array.from({ length: 50 }, () => ctx.adapter.incrementOne({ model: "twoFactor", where: [{ field: "userId", value: "u1" }, { field: "failedVerificationCount", operator: "lt", value: 5 }], increment: { failedVerificationCount: 1 } })));
  out.finalCount = rows(file, `select failedVerificationCount c from twoFactor`)[0].c;
  console.log(JSON.stringify(out));
  await db.close();
}
