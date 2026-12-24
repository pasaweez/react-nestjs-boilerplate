// Usage: tsx migrate.ts up|latest|down|to <name>   (DB_FILE env). Prints the Migrator result as JSON.
import Database from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import { Migrator, FileMigrationProvider } from "kysely/migration";
import * as fs from "node:fs/promises"; import * as path from "node:path"; import { fileURLToPath } from "node:url";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");
const raw = new Database(process.env.DB_FILE ?? "mig.sqlite");
const fk = raw.pragma("foreign_keys", { simple: true });
const db = new Kysely<any>({ dialect: new SqliteDialect({ database: raw }) });
const migrator = new Migrator({ db, provider: new FileMigrationProvider({ fs, path, migrationFolder: dir }) });
const [cmd, arg] = process.argv.slice(2);
const r = cmd === "down" ? await migrator.migrateDown() : cmd === "to" ? await migrator.migrateTo(arg) : await migrator.migrateToLatest();
console.log(JSON.stringify({ fkPragma: fk, error: r.error ? String((r.error as any).message ?? r.error) : undefined, results: r.results }));
await db.destroy();
