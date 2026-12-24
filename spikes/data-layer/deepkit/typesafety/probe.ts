import { Database } from "@deepkit/orm";
import { SQLiteDatabaseAdapter } from "@deepkit/sqlite";
import { User } from "../src/entities.js";
const db = new Database(new SQLiteDatabaseAdapter(":memory:"), [User]);
await db.query(User).filter({ emial: "x" }).find();          // wrong field name
await db.query(User).filter({ email: 42 }).find();           // wrong value type
await db.query(User).orderBy("emial").find();                // wrong orderBy field
