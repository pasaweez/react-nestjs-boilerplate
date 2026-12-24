import type { Candidate } from "../shared/domain.js";
import { openMongo, setupMongo } from "../mongo/raw-mongo.js";
import { openPg, setupPg } from "./postgres.js";
import { openSqlite, setupSqlite } from "./sqlite.js";

export const kysely: Candidate = {
  name: "kysely",
  supports: ["postgres", "sqlite", "mongodb"],
  async setup(db) { await (db === "postgres" ? setupPg("kysely") : db === "sqlite" ? setupSqlite("kysely") : setupMongo("kysely")); },
  open: (db, o) => (db === "postgres" ? openPg("kysely", o) : db === "sqlite" ? openSqlite("kysely") : openMongo("kysely", o)),
};
