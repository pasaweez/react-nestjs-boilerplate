import type { Candidate } from "../shared/domain.js";
import { openMongo, setupMongo } from "../mongo/raw-mongo.js";
import { openPg, setupPg } from "./postgres.js";
import { openSqlite, setupSqlite } from "./sqlite.js";

export const drizzle: Candidate = {
  name: "drizzle",
  supports: ["postgres", "sqlite", "mongodb"],
  async setup(db) { await (db === "postgres" ? setupPg("drizzle") : db === "sqlite" ? setupSqlite("drizzle") : setupMongo("drizzle")); },
  open: (db, o) => (db === "postgres" ? openPg("drizzle", o) : db === "sqlite" ? openSqlite("drizzle") : openMongo("drizzle", o)),
};
