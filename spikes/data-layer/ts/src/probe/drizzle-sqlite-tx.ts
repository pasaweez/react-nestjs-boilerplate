// Probe: Drizzle + better-sqlite3 with the natural async transaction form.
import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
const db = drizzle(new Database(":memory:"));
db.run(sql`CREATE TABLE t (id integer)`);
try {
  await db.transaction(async (tx) => { tx.run(sql`INSERT INTO t VALUES (1)`); });
  console.log("async tx: OK");
} catch (e) { console.log("async tx FAILED:", (e as Error).message); }
console.log("rows after:", db.all(sql`SELECT * FROM t`));
