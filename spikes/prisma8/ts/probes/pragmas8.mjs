import { loadCandidate } from "../dist/candidates.js";
import { openSqlite, applyPragmas } from "../../p8/dist/sqlite.js";
const mk = (n, codec) => (d) => d.query(d.raw.sql(Object.assign([`PRAGMA ${n}`], { raw: [`PRAGMA ${n}`] })).returnsRow({ [n]: { codecId: codec, nullable: false } }).build());
const c = await loadCandidate("prisma8"); await c.setup("sqlite");
const d = openSqlite("../data/prisma8.db"); await applyPragmas(d);
console.log("journal_mode", JSON.stringify(await mk("journal_mode","sqlite/text@1")(d)), "synchronous", JSON.stringify(await mk("synchronous","sqlite/integer@1")(d)), "foreign_keys", JSON.stringify(await mk("foreign_keys","sqlite/integer@1")(d)));
await d.close();
