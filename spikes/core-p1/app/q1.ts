// usage: node q1.ts <variant> <mode: ok|dupKey|accountFail>   env TX_OPTS=1 raises Prisma maxWait/timeout
import { copyFileSync, rmSync } from "node:fs";
import { betterAuth, getCurrentAdapter } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/client.ts";

export async function setup(variant: string, mode: string) {
  const file = `${import.meta.dirname}/data/${variant}-${mode}.db`;
  for (const s of ["", "-wal", "-shm"]) rmSync(file + s, { force: true });
  copyFileSync(`${import.meta.dirname}/data/${variant.startsWith("trigger") ? "trigger" : "base"}.db`, file);
  const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${file}` }), ...(process.env.TX_OPTS ? { transactionOptions: { maxWait: 30000, timeout: 30000 } } : {}) });
  if (mode === "dupKey") await prisma.outboxEvent.create({ data: { eventId: "pre", eventType: "seed", eventKey: "user.created:fixed-id", ownerId: "x", payload: "{}" } });

  const [txFlag, how] = variant.split("-"); // tx|notx - before|after|outer|trigger...
  const transaction = txFlag === "tx" || variant === "trigger-tx";
  const row = (u: any) => ({ eventId: crypto.randomUUID(), eventType: "user.created", eventKey: `user.created:${u.id}`, ownerId: u.id, payload: JSON.stringify({ id: u.id, email: u.email }) });
  const hooks: any = { user: { create: {} }, account: { create: {} } };
  hooks.user.create.before = async (user: any, ctx: any) => {
    const id = mode === "dupKey" ? "fixed-id" : (user.id ?? crypto.randomUUID());
    const data = { ...user, id };
    if (how === "before") await (await getCurrentAdapter(ctx.context.adapter)).create({ model: "outboxEvent", data: row(data) });
    if (how === "outer") await prisma.outboxEvent.create({ data: row(data) });
    return { data: { id } };
  };
  if (how === "after") hooks.user.create.after = async (user: any, ctx: any) => {
    await (await getCurrentAdapter(ctx.context.adapter)).create({ model: "outboxEvent", data: row(user) });
  };
  if (mode === "accountFail") hooks.account.create.before = async () => { throw new Error("forced account failure"); };

  const outboxPlugin: any = { id: "outbox", schema: { outboxEvent: { fields: {
    eventId: { type: "string" }, eventType: { type: "string" }, eventKey: { type: "string" }, ownerId: { type: "string" }, payload: { type: "string" } } } } };
  const auth = betterAuth({
    secret: "spike-secret-spike-secret-spike-secret", baseURL: "http://localhost:3000",
    database: prismaAdapter(prisma, { provider: "sqlite", transaction }),
    emailAndPassword: { enabled: true }, plugins: [outboxPlugin], databaseHooks: hooks,
    logger: { disabled: true }, rateLimit: { enabled: false }, telemetry: { enabled: false },
  });
  return { auth, prisma };
}
export const counts = async (p: any) => ({ user: await p.user.count(), account: await p.account.count(), session: await p.session.count(), outbox: await p.outboxEvent.count({ where: { NOT: { eventType: "seed" } } }) });

if (import.meta.main) {
  const [variant, mode] = process.argv.slice(2);
  const { auth, prisma } = await setup(variant, mode);
  const t = Date.now(); let result = "ok";
  try { await auth.api.signUpEmail({ body: { email: "a@example.test", password: "password-1234", name: "A" } }); }
  catch (e: any) { result = `ERR ${String(e.message).replace(/\s+/g, " ").slice(0, 110)}`; }
  console.log(JSON.stringify({ variant, mode, result, ms: Date.now() - t, ...(await counts(prisma)) }));
  if (mode === "ok" && process.env.SHOW) console.log(await prisma.user.findMany(), await prisma.outboxEvent.findMany());
  await prisma.$disconnect();
}
