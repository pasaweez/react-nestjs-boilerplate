# Data layer: migration workflows on SQLite (main) and MongoDB

Run date 2026-12-19. Measurements only, no final pick (the owner picks). No speed benchmark. Sources: `docs/research/sources/data-layer-migrations.md`. Spikes and rerun commands: `spikes/data-layer/migrations/README.md`. Extends `docs/research/data-layer.md`, which used schema sync (`schema.create()`, `db push`, `AutoMigrate`), not migration files.

## 1. Question and candidates

For each candidate: what does the real migration workflow do on SQLite and on Mongo, step by step, with data in the tables?

| Stack | Tool and version | SQLite | Mongo |
|---|---|---|---|
| MikroORM 7.2.16 | `@mikro-orm/migrations` / `@mikro-orm/migrations-mongodb` 7.2.16 | yes | yes (separate package) |
| Kysely 0.29.10 | `Migrator` (`kysely/migration`) | yes | no tool; `migrate-mongo` 14.0.7 tried |
| Drizzle 0.45.4 | `drizzle-kit` 0.31.11 | yes | no tool (same `migrate-mongo`, same hand-written files as Kysely) |
| Prisma | 7.10.1 `migrate` (SQLite); 6.19.3 `db push` (Mongo) | yes | `db push` only |
| ent 0.14.6 | versioned migrations through the Atlas Go library, goose format, applied with goose 3.30.2 | yes | no |
| GORM 1.31.2 | `AutoMigrate` + `Migrator()` API | yes | no |
| bun 1.3.0 | `bun/migrate` (SQL files) | yes | no |
| sqlc 1.31.1 + goose 3.30.2 | hand-written goose SQL; sqlc reads the migration dir | yes | no |
| Go Mongo | golang-migrate 4.20.1 `mongodb` driver | | yes |

Skipped: TypeORM. `data-layer.md` section 3.1 and 3.4 measured that `synchronize` crashes on Mongo (`MongoServerError ... The field 'sparse has value sparse: null, which is not convertible to bool`) and that `dataSource.transaction()` left the document after a throw. Not rerun here.

Go tool choice for sqlc: goose. Reasons from docs (sources 10, 11, 12): sqlc lists both goose and golang-migrate as supported migration directories and "ignores down migrations when parsing"; goose keeps Up and Down in one file; goose has a per-file `-- +goose NO TRANSACTION` switch, which the SQLite table rebuild needs; ent/Atlas can write goose-format files. golang-migrate has the equivalent `x-no-tx-wrap` for its SQLite driver (documented, not run for SQLite). golang-migrate was used only for Mongo, where it is the only Go tool with a Mongo driver that I found.

## 2. Method

Baseline schema as in the data-layer spike: users, watch_areas (FK users), quakes (indexes on time, mag), alerts (FK watch_areas; `quake_id` plain text, no FK). One migration per step: (1) initial; (2) add nullable `quakes.depth_km`; (3) rename `watch_areas.name` to `label`; (4) `alerts.sent_at` NOT NULL DEFAULT now (needs a rebuild in SQLite); (5) drop `watch_areas.min_magnitude`; (6) roll back step 5; (7) rerun the migrator, and run the chain on a file seeded with 1,000 rows per table after step 1. Extra step 8 (my addition): rebuild a parent table (`watch_areas.radius_km` default 50) because step 4 only rebuilds a child. After every step `sqlcheck.py` records row counts, `PRAGMA foreign_key_check`, FKs, indexes, and a checksum of the surviving columns. Each tool's connection had `foreign_keys=ON` unless noted (Prisma, MikroORM and Kysely/better-sqlite3 set it by default; goose, bun and GORM were given it in the DSN). Mongo: 1,000 documents per collection, single-node replica set, container `mig-mongo` on port 56117; checks are counts, indexes, the set of field names per collection, and a duplicate-email insert.

"Auto" = the tool wrote the migration from a schema change, and I changed no line. "Hand" = I wrote or edited it. Line counts are non-comment lines.

## 3. Results

### 3.1 SQLite, seeded with 1,000 rows per table

Every cell says what happened, with data checked (counts, FK check 0 violations, checksum) unless it says "failed".

| Step | MikroORM | Kysely | Drizzle | Prisma 7 | ent + Atlas lib + goose | GORM | bun migrate | sqlc + goose |
|---|---|---|---|---|---|---|---|---|
| 1 initial | auto (needs a `tsconfig.json` in the folder or the CLI stops: `Cannot resolve tsconfig at path`) | hand 18 | auto | auto | auto (own 25-line Go program to call `NamedDiff`) | auto (`AutoMigrate`) | hand 10 | hand 10 |
| 2 add nullable col | auto | hand 2 | auto | auto | auto | auto | hand 2 | hand 2 |
| 3 rename col | auto, `RENAME COLUMN`, data kept | hand 2 (`renameColumn`) | auto after an interactive prompt (answered through a pty), `RENAME COLUMN`, data kept | generated DROP + ADD (data loss); on seeded data it failed: `P3018 ... NOT NULL constraint failed: new_watch_areas.label`; one hand line (`RENAME COLUMN`) fixed it | generated ADD `label` NOT NULL, failed: `Cannot add a NOT NULL column with default value NULL`; hand-edited to `RENAME COLUMN`, then `atlas.sum` must be rehashed (see 3.3) | `AutoMigrate` failed with the same SQLite error; `Migrator().RenameColumn` worked (1 hand line) | hand 2 | hand 2 |
| 4 NOT NULL default (rebuild) | auto rebuild (create temp, copy, drop, rename, recreate index); rows, FK, index kept | hand 18 (up and down) | auto rebuild with `PRAGMA foreign_keys=OFF/ON`; kept | auto rebuild; kept | auto rebuild (needs `entsql.Default("CURRENT_TIMESTAMP")`; ent's `Default(time.Now)` is applied in Go only); kept | `AutoMigrate` rebuilt the table; kept | hand 14, file marked no-transaction | hand 14, `-- +goose NO TRANSACTION` |
| 5 drop col | auto `DROP COLUMN` | hand 2 | auto `DROP COLUMN` | auto, as a table rebuild; kept | not generated by default (no file written, no error); with `WithDropColumn(true)` it generated a parent rebuild that failed under goose, see 3.3 | `AutoMigrate` never drops (docs). `Migrator().DropColumn` failed with FK on: `FOREIGN KEY constraint failed`; worked with FK off | hand 2 | hand 2 |
| 6 roll back step 5 | auto `down()`, but on seeded data it failed: `Cannot add a NOT NULL column with default value NULL`; works on an empty DB; 1 hand line (a default) fixes it | hand 2; works | not possible: no down command | not possible: no down migrations | generated `Down` exists; for rebuild steps it is wrong (`DROP TABLE new_alerts` -> `no such table: new_alerts`) | not possible: no down in GORM | works (`Rollback` reverts the last group) | works |
| 7 rerun | no-op | no-op (`results: []`) | no-op | `No pending migrations to apply.` | no-op | `AutoMigrate` steps are no-ops; `RenameColumn` is not idempotent: `no such column: "name"` | no-op (`group=nil`) | no-op |
| 8 parent rebuild | auto; kept; FK check 0 | hand 14; naive version failed, see 3.3 | generated but failed, see 3.3 | auto; kept | generated, failed until `-- +goose NO TRANSACTION` was added | `AutoMigrate` default change worked, kept | hand 8 (no-tx file); kept | hand 8; kept |

Hand lines for steps 1 to 5 (up and down, steps 4 and 8 included where noted): MikroORM 0; Drizzle 0 (plus answering the rename prompt); Prisma 1 (the rename); ent 1 statement for rename, 1 line (`NO TRANSACTION`) per parent rebuild, plus about 20 lines of Go to rehash `atlas.sum`; GORM 1 call per rename and per drop; Kysely, bun and sqlc+goose write everything: steps 1 to 5 are 42 lines in Kysely (up and down in TypeScript) and 30 lines in the goose files (up and down together); bun has the same SQL split in `.up.sql` and `.down.sql` files.

MikroORM was also run on an empty file (`out-empty.log`): the whole chain applied and the down ran with no error. The other tools were run on the seeded file only.

### 3.2 What breaks, with the error text

- Drizzle, parent-table rebuild (`0005_parentrebuild.sql` is generated with `PRAGMA foreign_keys=OFF;` at the top). The migrator runs the file in one transaction, and SQLite says this pragma "is a no-op within a transaction" (source 2). Run through `migrate()` from `drizzle-orm/better-sqlite3/migrator` with FK on: `Failed to run the query '\nDROP TABLE `watch_areas`;' | cause: FOREIGN KEY constraint failed SQLITE_CONSTRAINT_FOREIGNKEY`. `drizzle-kit migrate` exits with code 1 and prints no error at all, only `applying migrations...` (seen in `/tmp` capture; the real cause appears only through the runtime migrator). Data was intact (rolled back). Adding `PRAGMA defer_foreign_keys=ON;` moved the failure to `COMMIT`. It passed only when the connection itself had `foreign_keys = OFF`, which also switches off enforcement for the app if reused.
- ent + goose: same failure on any parent-table rebuild: `failed to execute SQL query "DROP TABLE `watch_areas`;": constraint failed: FOREIGN KEY constraint failed (787)`. One line at the top of the file, `-- +goose NO TRANSACTION`, fixed it (source 11). Atlas wrote `PRAGMA foreign_keys = off;` into the file itself.
- Kysely, parent rebuild without a pragma: `FOREIGN KEY constraint failed`. Because Kysely's SQLite adapter has `supportsTransactionalDdl` false (source 4), migrations are not wrapped, so the half-done work stayed: table `watch_areas_new` was left behind and the retry failed with `table "watch_areas_new" already exists`. Adding `PRAGMA foreign_keys = off` and `on` around the rebuild works there because there is no transaction.
- Prisma rename: `Error: P3018 ... Database error code: 1299 ... NOT NULL constraint failed: new_watch_areas.label`. The failed migration is recorded; the next `migrate deploy` stops with `P3009 migrate found failed migrations in the target database` until it is resolved. `prisma migrate dev` in a non-interactive shell refuses once it has a data-loss warning: `Prisma Migrate has detected that the environment is non-interactive`. I ran it in a pty and answered yes to see the generated SQL. The generated SQL begins with `Warnings: You are about to drop the column `name` ... All the data in the column will be lost.`
- ent versioned migrations: (a) `NamedDiff` with the plain local dir while using goose-format files silently re-created every table in the next migration; the dir must be `sqltool.NewGooseDir`. (b) A hand edit without re-hashing: `diff error: validating migration directory: checksum mismatch`. (c) Drops are ignored unless `schema.WithDropColumn(true)`.
- GORM: a relation field typed with an older struct makes `AutoMigrate` of another model re-add that struct's old columns (step 4 failed once with `Cannot add a NOT NULL column with default value NULL` for this reason until the relation pointed to the current struct). `AutoMigrate` keeps no history table and writes no files.
- golang-migrate (Mongo): a JSON file with `{"$date": ...}` failed: `error: unmarshaling json error: error decoding key 0.0: invalid JSON input; expected {`; the next runs said `Dirty database version 4. Fix and force version.` until I replaced it with `$currentDate`.
- MikroORM down: see step 6 in the table.
- Atlas CLI: `go install ariga.io/atlas/cmd/atlas@latest` did not build on Go 1.27.5 (`golang.org/x/tools ... invalid array length -delta * delta`). The community binary from release.ariga.io ran (`atlas community version v1.3.1`) but its `migrate diff` with the ent schema source stopped with a message to install the non-community version, and the auto-mode classifier then denied a rerun, so I used the ent + Atlas Go library path instead. The Atlas CLI path is therefore not measured. The downloaded binary was deleted.

### 3.3 Mongo, 1,000 documents per collection

| Step | MikroORM `migrations-mongodb` | `migrate-mongo` (for Kysely, Drizzle) | golang-migrate `mongodb` | Prisma 6.19.3 |
|---|---|---|---|---|
| 1 initial (collections, unique `users.email`, indexes) | `migration:create --initial` printed "No changes required, schema is up-to-date" and wrote a blank file (empty `up()`, no `down()`). Hand-written: 14 lines. `schema:update --run` did create collections and indexes (`email_1` unique, `user_1`, `time_1`, `mag_1`, `area_1`); `schema:update --dump` throws `This method is not supported by MongoDriver driver` | hand 11 | hand, JSON | `db push`: all indexes created, `users_email_key` unique, duplicate rejected (E11000) |
| 2 add nullable field | no migration needed (schemaless); explicit no-op file | not needed | not needed (`{"ping":1}` placeholder) | nothing to do |
| 3 rename field | needed if old documents must be read as `label`; hand `$rename` 1 line | same, hand | same, hand JSON `update` with `$rename` | `db push` said the DB is in sync; documents keep `name`; no document change |
| 4 NOT NULL default | Mongo has no column default or NOT NULL. A backfill `updateMany` is the only data step; defaults for new documents live in app code (or a `$jsonSchema` validator, not tested) | same | `$currentDate` in `update` | nothing |
| 5 drop field | not required (extra fields are ignored by the app); hand `$unset` if you want it gone | same | same | documents keep `minMagnitude` |
| 6 roll back | hand `down()`: `$set` the old constant 4.5, so the old values are not recovered | same | same (`down 1` worked) | not possible |
| 7 rerun | no-op | no-op | `no change` | `db push` no-op |

All counts stayed 1000 after every step. The `mikro_orm_migrations`, `changelog`, `schema_migrations` and `migrate_advisory_lock` collections hold the history. `migrate-mongo up` applies every pending file; there is no "up to" option (I copied files one at a time to check each step). MikroORM Mongo migrations run in a session (`this.ctx`), which I passed to each call; the other two tools hand you the client and do not wrap anything. Prisma: `prisma migrate dev` on Mongo says `The "mongodb" provider is not supported with this command.`, and `db push` never changes documents.

No Mongo migration tool appeared for ent, GORM, bun or sqlc, so those Go stacks have golang-migrate (JSON `runCommand` files, source 12) as the one documented option; I ran only that.

### 3.4 Go SQLite drivers

The data-layer contract suite (9 subtests per candidate) ran with `DB_TYPE=sqlite CAND=bun,sqlc` under each driver, selected by a build tag (`go/drivers/internal/sqlitedrv`):

| | mattn/go-sqlite3 v1.14.55 (cgo) | modernc.org/sqlite v1.64.0 | ncruces/go-sqlite3 v0.39.0 (Wasm) |
|---|---|---|---|
| Contract suite, bun + sqlc | 18/18 pass | 18/18 pass | 18/18 pass |
| `CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build` | fails to compile in my wrapper: `undefined: sqlite3.Error` (README: "you are required to set the environment variable `CGO_ENABLED=1`") | builds, 6,680,736 B | builds, 8,278,176 B |
| `CGO_ENABLED=1` cross build from the Mac to linux/amd64 | fails: `gcc_amd64.S: unknown token in expression` (no cross C toolchain) | n/a | builds |
| Static binary linux/arm64 | 3,759,920 B, built inside `golang:1.27-alpine` with gcc and musl, `-linkmode external -extldflags "-static"` | 6,488,224 B, host build | 7,930,016 B, host build |
| `FROM scratch` image, linux/arm64 (content size / `docker images` size) | 1.81 MB / 5.57 MB | 2.83 MB / 9.33 MB | 3.55 MB / 11.5 MB |
| Same binary on `gcr.io/distroless/static-debian12` | not built | 3.55 MB / 15.5 MB (base alone 0.72 MB / 6.18 MB) | not built |
| Smoke test in the container (open, insert, unique error mapped) | pass, SQLite 3.55.0 | pass, SQLite 3.54.1 | pass, SQLite 3.55.0 |

Limits of the driver rows: the mattn compile failure comes from my wrapper naming `sqlite3.Error` (a cgo-only type); a program that does not reference it compiles with `CGO_ENABLED=0` but fails at run time (README says cgo is required; I did not run that case). amd64 images were not built or run (only arm64 runs natively here), only the amd64 compile was checked. GORM and ent were not rerun under other drivers: `gorm.io/driver/sqlite` wraps mattn and I did not test an alternative; ent was not tried. modernc runs with foreign keys off unless `_pragma=foreign_keys(1)` is in the DSN (I set it); the three drivers use different DSN pragma syntax. SQLite versions differ by one minor release. No speed claims.

## 4. Repo health

From `docs/research/repo-health.md` (2026-12-19, not remeasured): mikro-orm 70 releases in 12 months, PR closure 0.97; kysely 28, 0.95; drizzle-orm 30, 0.47 (issue resolution median 284.6 days); prisma/orm 44, 0.93; sqlc 2 releases, 0.94; ent 1 release, 0.57; bun 3, 0.81; GORM 1, 0.30; mongodb/mongo-go-driver 23, 0.96. Not in that file, so no health numbers: drizzle-kit alone, goose, golang-migrate, Atlas, migrate-mongo, mattn/go-sqlite3, modernc, ncruces.

## 5. Data favors

- Fewest hand-written lines on SQLite (steps 1 to 5): "Data favors MikroORM because it generated steps 1 to 5, including the rename and the rebuild, with 0 lines edited, and its parent-table rebuild passed with FK enforcement on." Drizzle also generated 1 to 5 but needs a TTY prompt for the rename.
- Safety of generated SQL on seeded data: "Data favors MikroORM because every Prisma and ent rename was generated as drop and add and failed on 1,000 rows, and Drizzle's and ent's generated parent rebuild failed with `FOREIGN KEY constraint failed`; MikroORM was the only generator whose output for steps 1 to 5 and 8 ran on the seeded file with no edit and no failure." Its generated down for step 5 did fail on seeded data (one line to fix).
- Down migrations: "Data favors MikroORM, Kysely, bun and goose because they ran a down on the seeded file; Drizzle, Prisma and GORM have none; ent's generated Down was wrong for rebuild steps."
- Mongo migration tooling: "Data favors MikroORM `migrations-mongodb` because it is the only candidate where one tool covers SQLite and Mongo with one CLI and a history collection, but its Mongo migrations are all hand-written (the generator wrote a blank file); `migrate-mongo` and golang-migrate give the same experience in separate tools." No difference found between the three Mongo tools in what survived the steps.
- Go SQLite migrations: "Data favors goose (with sqlc) because sqlc parsed every migration, including rename, rebuild and drop, and goose ran all steps and the down, and its per-file `NO TRANSACTION` solved the parent-rebuild failure; ent's generator needs that same edit plus a re-hash."
- SQLite driver for Go: "Data favors modernc or ncruces if `CGO_ENABLED=0` linux/amd64 builds matter (both built; mattn did not in my wrapper) and mattn if image size matters (scratch image 1.81 MB vs 2.83 MB and 3.55 MB content size)." All three passed the same contract suite for bun and sqlc.

## 6. Open questions and limits

- Interactive prompts: the Drizzle rename prompt and the Prisma data-loss confirm were answered through a pty (`common/ptyrun.py`). What drizzle-kit does with no TTY (CI) was not tested.
- Atlas CLI (`atlas migrate diff`, lint, rename handling) was not measured; only the Atlas Go library inside ent.
- FK enforcement depends on each driver's default. Drizzle and ent parent rebuilds pass only if FK is off or the file is non-transactional. I did not test whether production connections will have it on.
- MikroORM's parent rebuild passed with `foreign_keys` reported as 1 on its connection; I did not find out how (I did not read its source).
- Down for step 5 restores `min_magnitude` with the constant 4.5 that the seed also used, so the checksum matched only because of the seed. Real values are lost with any tool.
- golang-migrate was not run on SQLite; goose was not run on Mongo (it has no Mongo driver as far as I found; not verified).
- Mongo: a `$jsonSchema` validator as the equivalent of NOT NULL/default was not tested. Transactions inside Mongo migrations were not tested for rollback on failure.
- Not measured: Postgres (out of scope), migration speed, large tables (1,000 rows only), concurrent migrators, production lock behavior, TypeORM, gormigrate, sql-migrate, dbmate.
- Containers `mig-mongo` and images `mig-img-*` were removed at the end. `mig-build` ran with `--rm`.

## Reviewer notes (main session, 2026-12-20)

- Rerun `ts/mikroorm/run.sh seed`: 1,000 rows per table kept through steps 1 to 5 and the rerun, `fk_viol=0` at every step, and the step-5 down failed with the same SQLITE_ERROR as reported. The run regenerates migration files; the committed files were restored afterwards.
- Root cause behind the Drizzle and ent+goose rebuild failures, checked with the sqlite3 CLI: `PRAGMA foreign_keys=ON; BEGIN; PRAGMA foreign_keys=OFF;` still reports `foreign_keys=1` inside the transaction, and `0` outside it. So a tool that runs a table rebuild inside a transaction cannot turn FK checks off for it.
