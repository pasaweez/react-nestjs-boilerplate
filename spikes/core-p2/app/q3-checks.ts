import { setTimeout as sleep } from "node:timers/promises";
import Database from "better-sqlite3";
import { open, fresh, ev, short } from "./lib.ts";
const c = process.argv[2];
const keep = setInterval(() => {}, 1000);
const file = fresh(`q3-${c}`);
if (c === "commit-fail") {
  // make the adapter's COMMIT statement throw once, below the wrapper
  const { PrismaBetterSqlite3 } = await import("@prisma/adapter-better-sqlite3");
  let armed = false, raw: any; const seen: string[] = [];
  const connect = PrismaBetterSqlite3.prototype.connect;
  PrismaBetterSqlite3.prototype.connect = async function (this: any) {
    const a: any = await connect.call(this); raw = a.client;
    const p = a.client.prepare.bind(a.client);
    a.client.prepare = (q: string) => { if (/^(COMMIT|ROLLBACK)/i.test(q)) { seen.push(q); if (armed && q === "COMMIT") { armed = false; const e: any = new Error("database is locked"); e.code = "SQLITE_BUSY"; throw e; } } return p(q); };
    return a;
  };
  const { prisma } = await open("mutex", file, { commitGuard: !!process.env.GUARD });
  armed = true;
  const failed = await prisma.$transaction(async (t) => { await t.outboxEvent.create({ data: ev("in-failed-tx") }); }).then(() => "ok", short);
  const inTxAfter = raw.inTransaction;
  const plain = await prisma.outboxEvent.create({ data: ev("plain-after") }).then(() => "ok", short);
  const next = await prisma.$transaction(async (t) => { await t.outboxEvent.create({ data: ev("tx-after") }); }).then(() => "ok", short);
  const { execFileSync } = await import("node:child_process");
  const visible = execFileSync("sqlite3", [file, "select eventKey from OutboxEvent order by 1"]).toString().trim().split("\n");
  console.log(JSON.stringify({ c, guard: !!process.env.GUARD, failed: failed.slice(0, 80), inTxAfter, sqlSeen: seen, plain, next: next.slice(0, 90), inTxEnd: raw.inTransaction, visibleFromOtherProcess: visible }));
} else {
  const { prisma, interactive } = await open("mutex", file, { detect: true });
  const find = () => prisma.task.findUnique({ where: { id: "x" } }).then(() => "allowed", (e) => short(e).slice(0, 90));
  if (c === "find-inner") console.log(c, JSON.stringify(await interactive(find, { timeout: 1000 }).then((v) => v, short)));
  else {
    // same tick: one outer findUnique inside a tx, one innocent findUnique outside; both orders
    for (const order of ["outside-first", "inside-first"]) {
      let go!: () => void; const gate = new Promise<void>((r) => (go = r));
      let entered!: () => void; const inTx = new Promise<void>((r) => (entered = r));
      let innerRes: any;
      const tx = interactive(async () => { entered(); await gate; innerRes = find(); await innerRes; }, { timeout: 1000 }).then(() => "tx ok", (e) => short(e).slice(-90));
      await inTx;
      let outerRes: any;
      // both calls made synchronously in one macrotask
      const outside = () => (outerRes = find());
      if (order === "outside-first") { outside(); go(); } else { go(); queueMicrotask(() => queueMicrotask(outside)); }
      await sleep(50);
      const t = await tx;
      console.log(c, order, JSON.stringify({ inside: await innerRes, outside: await outerRes, tx: t }));
    }
  }
}
clearInterval(keep); process.exit(0);
