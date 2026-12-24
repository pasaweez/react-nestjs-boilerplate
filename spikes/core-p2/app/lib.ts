import { AsyncLocalStorage } from "node:async_hooks";
import { copyFileSync, rmSync } from "node:fs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaBetterSqlite3 as Fix } from "adapter-fix";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "./generated/client.ts";

export type Variant = "base" | "mutex" | "libsql" | "fix";
export const data = (n: string) => `${import.meta.dirname}/data/${n}.db`;
export function fresh(name: string) {
  const f = data(name);
  for (const s of ["", "-wal", "-shm"]) rmSync(f + s, { force: true });
  copyFileSync(data("base"), f);
  return f;
}

export const als = new AsyncLocalStorage<{ open: boolean }>();
function misuse() {
  if (als.getStore()?.open) throw new Error("OUTER_CLIENT_IN_TX: outer Prisma client used inside an interactive transaction; use the tx argument");
}

// Serialize every outer adapter call (queries and transactions) through one FIFO mutex.
function mutex(factory: any, o: { lockTimeoutMs?: number; detect?: boolean; lockFirst?: boolean; commitGuard?: boolean }) {
  let tail: Promise<void> = Promise.resolve();
  async function lock() {
    const prev = tail;
    let release!: () => void;
    tail = prev.then(() => new Promise<void>((r) => (release = r)));
    if (!o.lockTimeoutMs) await prev;
    else {
      let t: any;
      const won = await Promise.race([prev.then(() => true), new Promise<boolean>((r) => (t = setTimeout(r, o.lockTimeoutMs, false)))]);
      clearTimeout(t);
      if (!won) { prev.then(() => queueMicrotask(() => release())); throw new Error(`LOCK_TIMEOUT: waited ${o.lockTimeoutMs} ms for the SQLite connection`); }
    }
    await null;
    return release;
  }
  return wrap(factory, (a) => {
    for (const m of ["queryRaw", "executeRaw", "executeScript"]) {
      const f = a[m].bind(a);
      a[m] = async (q: any) => { if (o.detect) misuse(); const done = await lock(); try { return await f(q); } finally { done(); } };
    }
    const start = a.startTransaction.bind(a);
    a.startTransaction = async (level: any) => {
      if (o.detect) misuse();
      const done = await lock();
      let tx: any;
      try { tx = await start(level); } catch (e) { done(); throw e; }
      // take SQLite's write lock as the first statement: a deferred BEGIN then behaves like BEGIN IMMEDIATE,
      // without making the adapter's own BEGIN throw (which leaks its mutex in 7.10.1, prisma/orm#30881)
      if (o.lockFirst) {
        const sql = (s: string) => ({ sql: s, args: [], argTypes: [] });
        try { await tx.executeRaw(sql("DELETE FROM _prisma_migrations WHERE 0")); }
        catch (e) { await tx.executeRaw(sql("ROLLBACK")).catch(() => {}); await tx.rollback(); done(); throw e; }
      }
      // a failed COMMIT leaves SQLite inside the transaction and Prisma sends no ROLLBACK (prisma/orm#29933)
      if (o.commitGuard) {
        const exec = tx.executeRaw.bind(tx);
        tx.executeRaw = async (q: any) => {
          try { return await exec(q); }
          catch (e) { if (q.sql === "COMMIT") await exec({ sql: "ROLLBACK", args: [], argTypes: [] }).catch(() => {}); throw e; }
        };
      }
      for (const m of ["commit", "rollback"]) {
        const f = tx[m].bind(tx);
        tx[m] = async () => { try { return await f(); } finally { done(); } };
      }
      return tx;
    };
  });
}
function wrap(factory: any, patch: (a: any) => void) {
  const connect = factory.connect.bind(factory);
  factory.connect = async () => { const a = await connect(); patch(a); return a; };
  return factory;
}

export type Stats = { overlap: number; begins: number; rollbacks: number; commits: number; errors: Record<string, number>; onBegin?: () => void; log: string[] };
// Outermost layer: counts outer calls that ARRIVE while a transaction is open (BEGIN..COMMIT/ROLLBACK) and adapter errors.
function instrument(factory: any, s: Stats) {
  let open = 0;
  const err = (e: any) => { const k = e?.cause?.kind ? `${e.cause.kind}:${e.cause.originalCode ?? e.cause.extendedCode ?? ""}` : String(e?.message).slice(0, 40); s.errors[k] = (s.errors[k] ?? 0) + 1; throw e; };
  return wrap(factory, (a) => {
    for (const m of ["queryRaw", "executeRaw"]) {
      const f = a[m].bind(a);
      a[m] = (q: any) => { if (open) s.overlap++; return f(q).catch(err); };
    }
    const start = a.startTransaction.bind(a);
    a.startTransaction = async (level: any) => {
      if (open) s.overlap++;
      const tx = await start(level).catch(err);
      open++; s.begins++;
      for (const m of ["queryRaw", "executeRaw"]) { const f = tx[m].bind(tx); tx[m] = (q: any) => f(q).catch(err); }
      for (const m of ["commit", "rollback"] as const) {
        const f = tx[m].bind(tx);
        tx[m] = async () => { open--; s[`${m}s`]++; s.log.push(`${m}@${Date.now()}`); return f().catch(err); };
      }
      s.onBegin?.();
      return tx;
    };
  });
}

export async function open(variant: Variant, file: string, opts: { lockTimeoutMs?: number; detect?: boolean; immediate?: boolean; lockFirst?: boolean; commitGuard?: boolean; txOptions?: any } = {}) {
  // ALL=1 turns on the whole recommended configuration (use with variant "mutex")
  const o = process.env.ALL ? { ...opts, detect: true, lockFirst: true, commitGuard: true } : opts;
  const stats: Stats = { overlap: 0, begins: 0, rollbacks: 0, commits: 0, errors: {}, log: [] };
  let factory: any = variant === "libsql" ? new PrismaLibSql({ url: `file:${file}`, timeout: 5000 } as any) : variant === "fix" ? new Fix({ url: `file:${file}` }) : new PrismaBetterSqlite3({ url: `file:${file}` });
  if (o.immediate) factory = wrap(factory, (a) => { const p = a.client.prepare.bind(a.client); a.client.prepare = (sql: string) => p(sql === "BEGIN" ? "BEGIN IMMEDIATE" : sql); });
  if (variant === "mutex") factory = mutex(factory, o);
  const prisma = new PrismaClient({ adapter: instrument(factory, stats), ...(o.txOptions ? { transactionOptions: o.txOptions } : {}) });
  await prisma.$queryRawUnsafe("PRAGMA busy_timeout=5000");
  await prisma.task.count();
  const pragmas = async () => ({ journal: ((await prisma.$queryRawUnsafe("PRAGMA journal_mode")) as any)[0], busy: ((await prisma.$queryRawUnsafe("PRAGMA busy_timeout")) as any)[0] });
  // interactive transaction with outer-client detection
  const interactive = <T>(cb: (tx: any) => Promise<T>, opts?: any): Promise<T> =>
    prisma.$transaction((tx) => { const store = { open: true }; return als.run(store, async () => { try { return await cb(tx); } finally { store.open = false; } }); }, opts);
  return { prisma, stats, interactive, pragmas };
}
export const ev = (k: string) => ({ eventId: k, eventType: "t", eventKey: k, ownerId: "o", payload: "{}" });
export const short = (e: any) => `${e?.code ?? e?.name}: ${String(e?.message).replace(/\s+/g, " ").slice(-170)}`;
export const bigint = (_: string, v: any) => (typeof v === "bigint" ? Number(v) : v);
