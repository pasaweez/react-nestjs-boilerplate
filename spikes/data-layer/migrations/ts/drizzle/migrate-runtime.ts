// Runtime migrator (what an app would call at boot): prints the real error that drizzle-kit migrate swallows.
import Database from "better-sqlite3"; import { drizzle } from "drizzle-orm/better-sqlite3"; import { migrate } from "drizzle-orm/better-sqlite3/migrator";
const raw = new Database(process.env.DB_FILE ?? "mig.sqlite"); if (process.env.FK_OFF === "1") raw.pragma("foreign_keys = OFF");
const db = drizzle(raw);
try { migrate(db, { migrationsFolder: "./drizzle" }); console.log("ok fk_pragma=" + raw.pragma("foreign_keys", { simple: true })); } catch (e: any) { console.log("ERROR:", e.message.trim(), "| cause:", e.cause?.message, e.cause?.code); }
