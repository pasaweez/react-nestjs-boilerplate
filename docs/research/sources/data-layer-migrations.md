# Sources: data-layer-migrations

Fetched 2026-12-19 with curl (raw GitHub files, docs HTML stripped of tags) into `/tmp/mig-src`; the quotes below were matched in the fetched text. Fetch script: `spikes/data-layer/migrations/common/fetch-sources.sh` and `fetch-sources2.sh`. Whitespace in HTML pages was collapsed.

## 1. SQLite, ALTER TABLE (12-step table rebuild)
URL: https://www.sqlite.org/lang_altertable.html. Fetched 2026-12-19. Section 7 "Making Other Kinds Of Table Schema Changes".
- "If foreign key constraints are enabled, disable them using PRAGMA foreign_keys=OFF. Start a transaction."
- "Use CREATE TABLE to construct a new table "new_X" that is in the desired revised format of table X."
- "Drop the old table X: DROP TABLE X. Change the name of new_X to X using: ALTER TABLE new_X RENAME TO X."
Used for: why steps 4 and 5 (default change, parent table) need a rebuild, and why FK handling matters.

## 2. SQLite, PRAGMA foreign_keys
URL: https://www.sqlite.org/pragma.html (section foreign_keys). Fetched 2026-12-19.
- "This pragma is a no-op within a transaction; foreign key constraint enforcement may only be enabled or disabled when there is no pending"
Used for: explains Drizzle and ent+goose parent-table rebuild failure: the generated `PRAGMA foreign_keys=OFF` runs inside the migrator's transaction and does nothing.

## 3. MikroORM, Migrations
URL: https://raw.githubusercontent.com/mikro-orm/mikro-orm/master/docs/docs/migrations.md (mikro-orm.io/docs/migrations returned HTTP 503). Fetched 2026-12-19.
- "To use migrations, you need to first install `@mikro-orm/migrations` package for SQL driver or `@mikro-orm/migrations-mongodb` for MongoDB, and register the `Migrator` extension in your ORM config."
- "Migrations are by default wrapped in a transaction."
- Section "MongoDB support": "Migrations for MongoDB use a separate package: `@mikro-orm/migrations-mongodb`, and should be otherwise compatible with the current CLI commands. Use `this.getCollection()` or `this.getDb()` to manipulate the database."
- Section Snapshots: "Creating new migration will automatically save the target schema snapshot into migrations folder."
Used for: package split, transaction default, Mongo migrations are hand-written with `getCollection()`.

## 4. Kysely, migrator source
URLs: https://raw.githubusercontent.com/kysely-org/kysely/master/src/dialect/sqlite/sqlite-adapter.ts and .../src/migration/migrator.ts. Fetched 2026-12-19.
- sqlite-adapter.ts: `override get supportsTransactionalDdl(): boolean { return false }`
- migrator.ts: `const disableTransactions = options?.disableTransactions ?? this.#props.disableTransactions` and "Transactional DDL is not supported in this dialect."
Used for: Kysely does not wrap SQLite migrations in a transaction (also measured: leftover `watch_areas_new` after a failed migration). In 0.29 `Migrator` and `FileMigrationProvider` are imported from `kysely/migration`, not from `kysely` (measured: the root export is a type error stub).

## 5. Drizzle Kit, generate and migrations
URLs: https://orm.drizzle.team/docs/drizzle-kit-generate and https://orm.drizzle.team/docs/migrations. Fetched 2026-12-19.
- generate page: "prompt developer for renames if necessary"
- Sidebar command list of the Drizzle Kit docs: "generate migrate push pull export check up studio" (no `down`/rollback command; `up` upgrades snapshots). Inferred from the list, not from a sentence stating there is no down.
Used for: rename prompt (needs a TTY, driven with a pty in the spike) and no down migrations.

## 6. Prisma, customizing migrations and MongoDB
URLs: https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations ; https://www.prisma.io/docs/orm/prisma-migrate/workflows/prototyping-your-schema ; https://www.prisma.io/docs/orm/overview/databases/mongodb. Fetched 2026-12-19.
- customizing: "By default, renaming a field in the schema results in a migration that will: CREATE a new column (for example, fullname) DROP the existing column (for example, name) and the data in that column"
- customizing: "To actually rename a field and avoid data loss when you run the migration in production, you need to modify the generated migration SQL before applying it to the database."
- MongoDB page: "use db push to push changes in your schema to the database"
- prototyping: "db push uses the same engine as Prisma Migrate to synchronize your Prisma schema with your database schema."
Used for: rename needs a hand edit; Mongo has `db push` only. Measured: `prisma migrate dev` on MongoDB (6.19.3) fails with `The "mongodb" provider is not supported with this command.`

## 7. ent, versioned migrations
URL: https://entgo.io/docs/versioned-migrations. Fetched 2026-12-19.
- "There are two ways for Ent to determine the current state: Replay the existing migration directory and inspect the schema (default) Connect to an existing database and inspect the schema"
- "…can be applied by many existing migration tools, such as golang-migrate, Flyway, and Liquibase."
Used for: replay mode, and that the files are applied by an external tool (goose here). The page did not mention `WithDropColumn`; the finding that drops need it comes from running (see report).

## 8. GORM, migration
URL: https://gorm.io/docs/migration.html. Fetched 2026-12-19.
- "AutoMigrate will create tables, missing foreign keys, constraints, columns and indexes. It will change existing column's type if its size, precision changed, or if it's changing from non-nullable to nullable. It WON'T delete unused columns to protect your data."
- Migrator interface lists `RenameColumn(dst interface{}, oldName, field string) error` and `HasColumn`.
Used for: AutoMigrate never drops or renames; explicit Migrator calls are the migration path.

## 9. bun, migrations
URL: https://bun.uptrace.dev/guide/migrations.html. Fetched 2026-12-19.
- "A migration can be a regular Go function or a text file with SQL commands."
- "You can use --bun:split line as a separator to create migrations with multiple statements."
Used for: bun migrations are hand-written; no generator.

## 10. sqlc, migration tools
URL: https://raw.githubusercontent.com/sqlc-dev/sqlc/main/docs/howto/ddl.md. Fetched 2026-12-19.
- "sqlc ignores down migrations when parsing SQL files."
- "sqlc supports parsing migrations from the following tools: atlas, dbmate, golang-migrate, goose, sql-migrate, tern" (list of links).
- "To enable migration parsing, specify the migration directory instead of a schema file"
Used for: sqlc reads goose or golang-migrate directories directly.

## 11. goose, README
URL: https://raw.githubusercontent.com/pressly/goose/master/README.md. Fetched 2026-12-19.
- "You may optionally add `-- +goose NO TRANSACTION` to the top of your migration file in order to skip transactions within that specific migration file. Both Up and Down migrations within this file will be run without transactions."
- "Each migration file must have exactly one `-- +goose Up` annotation. The `-- +goose Down` annotation is optional."
Used for: goose is the pick for sqlc: Up and Down in one file, a per-file NO TRANSACTION switch (needed for the SQLite `PRAGMA foreign_keys`), and it is also the format ent/Atlas writes.

## 12. golang-migrate, README of the mongodb and sqlite drivers
URLs: https://raw.githubusercontent.com/golang-migrate/migrate/master/database/mongodb/README.md and .../database/sqlite/README.md. Fetched 2026-12-19.
- mongodb: "Migrations support json format. It contains array of commands for `db.runCommand`. Every command is executed in separate request to database"
- mongodb: "All keys have to be in quotes `"`"
- sqlite: "`x-no-tx-wrap` | `NoTxWrap` | Disable implicit transactions when `true`. Migrations may, and should, contain explicit `BEGIN` and `COMMIT` statements."
Used for: the only Go tool in this set with a Mongo driver; migrations are JSON runCommand arrays.

## 13. SQLite drivers for Go
- mattn: https://raw.githubusercontent.com/mattn/go-sqlite3/master/README.md. "_go-sqlite3_ is *cgo* package. If you want to build your app using go-sqlite3, you need gcc." and "***Important: because this is a `CGO` enabled package, you are required to set the environment variable `CGO_ENABLED=1` and have a `gcc` compiler present within your path.***"
- ncruces: https://raw.githubusercontent.com/ncruces/go-sqlite3/main/README.md. "`github.com/ncruces/go-sqlite3` is a `cgo`-free [SQLite](https://sqlite.org/) wrapper." (and it wraps a Wasm build of SQLite). The `embed` package prints "If you're reading this, you're unnecessarily importing github.com/ncruces/go-sqlite3/embed." when run (measured, harmless text from the binary).
- modernc: https://gitlab.com/cznic/sqlite/-/raw/master/README.md. Heading "Pure-Go SQLite, no cgo".
Used for: driver comparison.

## 14. Measured by this task (not from a page)
Versions, commands and raw logs: `spikes/data-layer/migrations/` (README there). Versions used: MikroORM 7.2.16, Kysely 0.29.10, drizzle-kit 0.31.11 with drizzle-orm 0.45.4, Prisma 7.10.1 (SQLite) and 6.19.3 (Mongo), migrate-mongo 14.0.7, better-sqlite3 13.2.0, mongodb 7.10.1, ent 0.14.6, Atlas library ariga.io/atlas v0.36 (through ent), goose v3.30.2, golang-migrate v4.20.1, sqlc 1.31.1, bun 1.3.0, GORM 1.31.2, mattn/go-sqlite3 v1.14.55 (SQLite 3.55.0), modernc.org/sqlite (SQLite 3.54.1), ncruces/go-sqlite3 (SQLite 3.55.0), Mongo 7 single-node replica set `rs0`, Go 1.27.5, Node 24.20.0.
