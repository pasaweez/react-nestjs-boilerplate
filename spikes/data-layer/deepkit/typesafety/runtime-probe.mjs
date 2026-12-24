// What happens at run time when the filter has a wrong field name (it compiles, see probe.ts line 5)?
import { Database } from "@deepkit/orm";
import { SQLiteDatabaseAdapter } from "@deepkit/sqlite";
import { User } from "../dist/deepkit/src/entities.js";
const db = new Database(new SQLiteDatabaseAdapter(":memory:"), [User]);
await db.migrate();
const u = new User(); u.id = "a".repeat(24); u.email = "x@y.z"; await db.persist(u);
try { console.log("rows:", (await db.query(User).filter({ emial: "nope" }).find()).length, "(table has 1 row)"); } catch (e) { console.log("threw:", e.message.split("\n")[0]); }
