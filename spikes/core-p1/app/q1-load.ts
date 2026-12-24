// N concurrent sign-ups; optionally every 5th fails at account insert. Reports HTTP-level successes vs rows.
import { setup } from "./q1.ts";
const [variant, n, failEvery] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4] ?? 0)];
const { auth, prisma } = await setup(variant, "ok");
if (failEvery) {
  const ctx: any = await auth.$context;
  const orig = ctx.internalAdapter.linkAccount; let i = 0;
  ctx.internalAdapter.linkAccount = async (a: any) => { if (++i % failEvery === 0) throw new Error("forced"); return orig(a); };
}
const t = Date.now(); const errs: Record<string, number> = {}; const ok: string[] = [];
await Promise.all(Array.from({ length: n }, (_, i) => auth.api.signUpEmail({ body: { email: `u${i}@example.test`, password: "password-1234", name: "A" } })
  .then((r: any) => ok.push(r.user.id), (e: any) => { const k = String(e.message).replace(/\s+/g, " ").slice(-90); errs[k] = (errs[k] ?? 0) + 1; })));
const users = new Set((await prisma.user.findMany()).map((u) => u.id));
const accounts = await prisma.account.count(), outbox = await prisma.outboxEvent.count();
console.log(JSON.stringify({ variant, n, failEvery, txOpts: !!process.env.TX_OPTS, ms: Date.now() - t, ok: ok.length, okButUserMissing: ok.filter((id) => !users.has(id)).length, user: users.size, account: accounts, outbox, errs }));
await prisma.$disconnect();
