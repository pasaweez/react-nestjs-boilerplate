import { openSqlite } from "../../p8/dist/sqlite.js";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../dist/prisma/generated/sqlite/client.js";
const res = {};
const d = openSqlite("../data/prisma8.db");
const q = async (name, codec) => { const plan = d.raw.sql([`PRAGMA ${name}`]).returnsRow({ [name]: { codecId: codec, nullable: false } }).build(); const rows = await d.query(plan).toArray?.() ?? await d.query(plan); return JSON.stringify(rows); };
for (const [n, c] of [["journal_mode","sqlite/text@1"],["synchronous","sqlite/integer@1"],["foreign_keys","sqlite/integer@1"],["busy_timeout","sqlite/integer@1"]]) { try { res["prisma8_"+n] = await q(n,c); } catch (e) { res["prisma8_"+n] = "ERR " + String(e.message).slice(0, 160); } }
await d.close();
const c = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: "file:../data/prisma.db" }) });
for (const n of ["journal_mode","synchronous","foreign_keys","busy_timeout"]) res["prisma7_"+n] = JSON.stringify(await c.$queryRawUnsafe(`PRAGMA ${n}`), (k,v)=>typeof v==="bigint"?Number(v):v);
await c.$disconnect();
console.log(JSON.stringify(res, null, 1));
