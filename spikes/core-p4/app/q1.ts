// node q1.ts <run> ; NOLOCK=1 = negative control (guard 1 off)
import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { setTimeout as sleep } from "node:timers/promises";
import { createDb, stats } from "./db.ts";
import { fresh, rows, short, watchdog } from "./lib.ts";

const lock = !process.env.NOLOCK;
const file = fresh(`q1-${lock ? "guard" : "nolock"}-${process.argv[2] ?? 1}`);
const db = createDb(file, { lock, txProp: "hidden" });
const auth = betterAuth({ baseURL: "http://localhost:3000", secret: "p4-secret-p4-secret-p4-secret-0123456789",
  database: prismaAdapter(db.client, { provider: "sqlite", transaction: false }),
  emailAndPassword: { enabled: true }, rateLimit: { enabled: false }, logger: { disabled: true } });
await auth.$context;

const t0 = Date.now(), WINDOW = 2500;
const count = (m: Record<string, number>, k: string) => (m[k] = (m[k] ?? 0) + 1);
const su = { ok: [] as { id: string; email: string }[], err: {} as Record<string, number>, done: 0, last: 0 };
const tx = { marker: 0, other: {} as Record<string, number>, committed: 0, done: 0, firstAt: 0, lastAt: 0 };
const pl = { ok: [] as string[], err: {} as Record<string, number>, done: 0 };
const dog = watchdog(() => ({ signUps: su.done, tx: tx.done, plain: pl.done }));

const signUps = Array.from({ length: 200 }, (_, i) => { const email = `u${i}@example.test`;
  return auth.api.signUpEmail({ body: { email, password: "password-1234", name: "A" } })
    .then((r: any) => su.ok.push({ id: r.user.id, email }), (e: any) => count(su.err, short(e)))
    .finally(() => { su.done++; su.last = Date.now() - t0; }); });
const txs = Array.from({ length: 50 }, async (_, i) => { await sleep((i * WINDOW) / 50);
  try { await db.transaction(async (t) => { tx.firstAt ||= Date.now() - t0; await t.plain.create({ data: { id: `rb${i}`, kind: "rolledback" } }); await sleep(15); tx.lastAt = Date.now() - t0; throw new Error("MARKER"); }); tx.committed++; }
  catch (e: any) { if (e.message === "MARKER") tx.marker++; else count(tx.other, short(e)); }
  tx.done++; });
const plains = Array.from({ length: 200 }, async (_, i) => { await sleep((i * WINDOW) / 200);
  try { await db.client.plain.create({ data: { id: `p${i}`, kind: "plain" } }); pl.ok.push(`p${i}`); } catch (e) { count(pl.err, short(e)); }
  pl.done++; });
await Promise.all([...signUps, ...txs, ...plains]);
const ms = Date.now() - t0; clearTimeout(dog);
const loadGuardThrows = stats.guardThrows;

const U = new Set(rows(file, `select id from user`).map((r) => r.id)), A = new Set(rows(file, `select userId from account`).map((r) => r.userId));
const O = new Set(rows(file, `select eventKey from OutboxEvent`).map((r) => r.eventKey)), P = new Set(rows(file, `select id from Plain where kind='plain'`).map((r) => r.id));
const rb = rows(file, `select count(*) n from Plain where kind='rolledback'`)[0].n;

// sign-in + getSession through the same proxy
let signIn: any;
try {
  const res: any = await auth.api.signInEmail({ body: { email: su.ok[0].email, password: "password-1234" }, returnHeaders: true });
  const cookie = res.headers.getSetCookie().map((c: string) => c.split(";")[0]).join("; ");
  const s: any = await auth.api.getSession({ headers: new Headers({ cookie }) });
  signIn = { signInUser: res.response.user.id === su.ok[0].id, getSessionUser: s?.user.id === su.ok[0].id };
} catch (e) { signIn = short(e); }

// positive control: sign-up through the outer client inside a transaction must be rejected
let control: any;
const before = stats.guardThrows;
try { await db.transaction(async () => { await auth.api.signUpEmail({ body: { email: "inside@example.test", password: "password-1234", name: "A" } }); }); control = "NOT CAUGHT"; }
catch (e) { control = short(e); }
const controlInfo = { error: control, guardThrows: stats.guardThrows - before, userRow: rows(file, `select count(*) n from user where email='inside@example.test'`)[0].n };

console.log(JSON.stringify({ lock, ms,
  signUp: { ok: su.ok.length, errors: su.err, lastDoneAtMs: su.last, okMissingUser: su.ok.filter((r) => !U.has(r.id)).length, okMissingAccount: su.ok.filter((r) => !A.has(r.id)).length, okMissingOutbox: su.ok.filter((r) => !O.has(`user.created:${r.id}`)).length },
  rows: { user: U.size, account: A.size, outbox: O.size },
  rollbackTx: { markerRejected: tx.marker, otherErrors: tx.other, committed: tx.committed, rolledBackRowsLeft: rb, firstAtMs: tx.firstAt, lastAtMs: tx.lastAt },
  plain: { ok: pl.ok.length, errors: pl.err, okMissing: pl.ok.filter((i) => !P.has(i)).length },
  overlapArrivals: stats.overlap, begins: stats.begins, rollbacks: stats.rollbacks, outerClientThrowsInLoad: loadGuardThrows, signIn, control: controlInfo,
  clientPropsRead: [...stats.props].sort() }));
await db.close();
