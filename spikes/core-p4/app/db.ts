// guard 1-3: P2 lib.ts mutex() with lockFirst + commitGuard (adapter-level detect removed). guard 4: client extension.
import { AsyncLocalStorage } from "node:async_hooks";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/client.ts";

export const stats = { open: 0, overlap: {} as Record<string, number>, begins: 0, commits: 0, rollbacks: 0, guardThrows: 0, props: new Set<string>() };
const als = new AsyncLocalStorage<{ open: boolean }>();
const sql = (s: string) => ({ sql: s, args: [], argTypes: [] });

function guardAdapter(factory: any, useLock: boolean) {
  let tail: Promise<void> = Promise.resolve();
  async function lock() {
    if (!useLock) return () => {};
    const prev = tail; let release!: () => void;
    tail = prev.then(() => new Promise<void>((r) => (release = r)));
    await prev; await null; return release;
  }
  // counts outer calls that ARRIVE while a transaction is open
  const arrive = (q: any) => { if (stats.open) { const t = /(?:INTO|FROM|UPDATE)\s+`?(?:main`?\.`?)?(\w+)/i.exec(q?.sql ?? "")?.[1] ?? "begin"; stats.overlap[t] = (stats.overlap[t] ?? 0) + 1; } };
  const connect = factory.connect.bind(factory);
  factory.connect = async () => {
    const a = await connect();
    for (const m of ["queryRaw", "executeRaw", "executeScript"]) {
      const f = a[m].bind(a);
      a[m] = async (q: any) => { arrive(q); const done = await lock(); try { return await f(q); } finally { done(); } };
    }
    const start = a.startTransaction.bind(a);
    a.startTransaction = async (level: any) => {
      const done = await lock(); let tx: any;
      try { tx = await start(level); } catch (e) { done(); throw e; }
      stats.open++; stats.begins++;
      try { await tx.executeRaw(sql("DELETE FROM _prisma_migrations WHERE 0")); }
      catch (e) { await tx.executeRaw(sql("ROLLBACK")).catch(() => {}); await tx.rollback(); stats.open--; done(); throw e; }
      const exec = tx.executeRaw.bind(tx);
      tx.executeRaw = async (q: any) => { try { return await exec(q); } catch (e) { if (q.sql === "COMMIT") await exec(sql("ROLLBACK")).catch(() => {}); throw e; } };
      for (const m of ["commit", "rollback"] as const) {
        const f = tx[m].bind(tx);
        tx[m] = async () => { try { return await f(); } finally { stats.open--; stats[`${m}s`]++; done(); } };
      }
      return tx;
    };
    return a;
  };
  return factory;
}

/** txProp: what `client.$transaction` is. "hidden" = undefined; "throws" = a function that throws (db.ts sketch wording). */
export function createDb(file: string, o: { lock: boolean; txProp: "hidden" | "throws" }) {
  const base = new PrismaClient({ adapter: guardAdapter(new PrismaBetterSqlite3({ url: `file:${file}` }), o.lock) });
  const ext = base.$extends({ query: { $allOperations({ args, query }: any) {
    if (als.getStore()?.open) { stats.guardThrows++; throw new Error("OUTER_CLIENT_IN_TX: outer Prisma client used inside a transaction; use the tx argument"); }
    return query(args);
  } } });
  const client = new Proxy(ext as any, {
    get(t, p) {
      if (typeof p === "string") stats.props.add(p);
      if (p === "$transaction") return o.txProp === "hidden" ? undefined : () => { throw new Error("PROXY_NO_TRANSACTION"); };
      return Reflect.get(t, p);
    },
  });
  const transaction = <T>(fn: (tx: any) => Promise<T>): Promise<T> =>
    base.$transaction((tx) => { const s = { open: true }; return als.run(s, async () => { try { return await fn(tx); } finally { s.open = false; } }); });
  return { client, transaction, close: () => base.$disconnect() };
}
