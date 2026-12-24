# Data layer: one library for SQLite and MongoDB

Run date 2026-12-19 to 2026-12-20. Measurements only, no final pick (the owner picks). Raw numbers: `results/data-layer-onelib-2026-12-20.json`, repo health `results/onelib-repo-health-2026-12-20.json`. Sources: `docs/research/sources/data-layer-onelib.md` (cited as S1 to S13). Spikes and rerun commands: `spikes/data-layer/README.md` (section "One-library spike"). Extends `docs/research/data-layer.md` and `docs/research/data-layer-migrations.md`; Postgres is out of scope.

Owner frame (2026-12-20): one database at a time. SQLite is the daily database, MongoDB a possible later move that must not change logic code. So SQLite numbers are primary below; Mongo numbers are secondary and labelled so.

## 1. Question and candidates

Can one library, with one model and one repository API, run the same service code on SQLite and MongoDB, and what does switching cost?

| Candidate | Version | SQLite | Mongo | Notes |
|---|---|---|---|---|
| MikroORM | 7.2.16 | `@mikro-orm/sqlite` | `@mikro-orm/mongodb` | TS 7.1.2. Reused from the earlier spike |
| Prisma 7 + 6 | 7.10.1 (SQLite), 6.19.3 (Mongo) | adapter-better-sqlite3 | 6.19.3 only | The earlier setup: two majors |
| Prisma 6 on both | 6.19.3 | Rust engine, no adapter | same | New variant `prisma6sqlite` (owner request) |
| Deepkit ORM | 1.1.0 (orm, sqlite, mongo, type, type-compiler) | `@deepkit/sqlite` (better-sqlite3 12.11.1) | `@deepkit/mongo` (own BSON client) | New. Needs TypeScript 6.0.3, not 7 (3.4) |
| upper/db | v4.19.8 | adapter `sqlite`, driver mattn/go-sqlite3 (cgo) | adapter `mongo`, mongo-go-driver v2 | New. Go 1.27.5 |

Environment: Apple M3, 16 GB; Node 24.20.0, Go 1.27.5, TypeScript 7.1.2 (all but Deepkit), 6.0.3 (Deepkit); Mongo `mongo:7` (7.0.50), single-node replica set `rs0`, container `one-mongo` on port 56600, 2 CPUs and 2 GB; SQLite files in WAL mode. Seed per DB through each candidate's own repositories: 1,000 users, 5,000 areas, 50,000 quakes.

### 1.1 Other libraries checked (not benchmarked)

Checked on npm, pkg.go.dev (module proxy) and GitHub on 2026-12-20 (S12). A library is dropped when I found no SQLite plus MongoDB support behind one model API, or it is not maintained.

| Library | What I found | Dropped because |
|---|---|---|
| TypeORM 1.1.4 | SQLite and Mongo, one `DataSource` | Already measured: `synchronize` crashes on Mongo, `dataSource.transaction()` did not roll back (`data-layer.md` 3.4). Not rerun |
| Waterline 0.15.2 + `sails-mongo` 2.1.2 + `sails-sqlite` 0.2.8 | Both DBs behind one model API, with adapters | Waterline repo has issues disabled, last tag 2016-11-12, 0 commits in the 12-month window; no TypeScript types (`types` empty); `sails-mongo` last published 2024-09-12. `sails-sqlite` 0.2.8 is new and unproven. Not built |
| LoopBack `loopback-datasource-juggler` 7.0.6 + connectors `loopback-connector-mongodb` 8.0.5 and `loopback-connector-sqlite3` 3.0.0 | Both DBs behind one model API | `loopback-connector-sqlite3` last published 2024-07-09; the LoopBack stack is a framework, not a library you drop into another framework; repo health: 12 tags, last 2017-03-13, 0 releases in window, 94 of 100 sampled PRs without a response. Not built |
| Feathers `@feathersjs/mongodb` and `@feathersjs/knex` 5.0.57 | Both DBs, but through two different adapters with different query options | Two adapters again, not one model API. No `types` in the package metadata |
| Payload `@payloadcms/db-sqlite` and `@payloadcms/db-mongodb` 3.97.0 | Both DBs, one config | A CMS: the DB adapter is not usable without Payload. Out of scope for a boilerplate data layer |
| RxDB 17.7.2 | Storage layer, many backends | A local-first reactive database, not a repository layer over a server DB |
| Drizzle, Kysely | SQL only | Two-adapter setups, the owner already ruled these out |
| Mongoose, `mongodb` driver | Mongo only | No SQLite |
| Go: GORM 1.31.2, ent 0.14.6, bun 1.3.0, sqlc 1.31.1, go-xorm/xorm, go-rel/rel, gogf/gf, gobuffalo/pop, goqu, sqlx | SQL only | No Mongo adapter (gf: `contrib/drivers` lists `clickhouse dm gaussdb mariadb mssql mysql oceanbase oracle pgsql sqlite sqlitecgo tidb`; READMEs of rel, xorm, pop, goqu, sqlx, ent, gorm contain 0 occurrences of "mongo") |
| Go: `kamva/mgm`, `qiniu/qmgo` | Mongo only | No SQLite |

Result: upper/db is still the only Go library I found with both adapters under one API. In TypeScript, the only two with first-party SQLite and Mongo behind one model are MikroORM and Deepkit (plus Prisma with two majors, and TypeORM which failed earlier). Limit: this is a search of three registries, not proof that nothing else exists.

## 2. Method

- Same contract suite as before (`ts/src/shared/contract.ts`, `go/internal/contract/contract.go`): 9 tests (create user with string id, unique email -> typed error, create and list areas, idempotent upsert, last-24h listing newest first, alerts, transaction commit, transaction rollback, duplicate email inside a transaction). Suite has no DB branches. Domain: User, WatchArea, Quake, Alert.
- Latency (`bench/run-onelib-latency.sh`): 250 warm-up rounds, then 1,000 measured rounds, 5 runs, per DB. Per round every op runs once per candidate, in one process, start order rotated each round (TS: MikroORM, Prisma, Prisma 6 on SQLite, Deepkit; Go: upper/db with sqlc and GORM as reference). Because candidates alternate inside every round, the machine load hits all of them alike, so the relative numbers are fair even though the machine was shared. Absolute numbers are about 1.5x to 2x higher than in `data-layer.md` (for example Prisma 7 SQLite getById 436 us now vs 204 us then; MikroORM 660 vs 321): the load average was high, the ratio MikroORM/Prisma stayed about the same (1.5x now, 1.6x then). Load average (1, 5, 15 min) at the start of each run: 10.98 14.12 17.21 to 32.60 22.31 18.77, mostly 12 to 19; at the end 25.64 29.07 26.79 (`results-raw/onelib-load.log`; 8 CPUs). Median of the 5 per-run medians, spread = min..max of the per-run medians.
- RSS after 250 warm-up rounds (3 processes, median) and cold start (hyperfine, 3 warm-up, 20 runs, process start to first get-by-id). These two are NOT interleaved, and they ran at load 22 to 29, so they are inflated and noisy (Go cold start 119 to 171 ms here vs 39 to 59 ms in `data-layer.md`). Use them only as rough ordering.
- Switch cost: line counts from `bench/count-onelib.sh` (`results-raw/onelib-line-counts.txt`) and by reading the glue files.
- Rerun: see the spike README. Repo health: `bench/onelib-health.sh` runs `scripts/repo-health/health.py` unchanged on `bench/onelib-repos.txt` (the script supports `--only`, but the repos must be in `repos.txt`; I did not edit that file, so the wrapper swaps the list in memory).

## 3. Results

### 3.1 Contract suite

All pass on SQLite and Mongo (`results-raw/onelib-contract-ts.txt`, `onelib-contract-go.txt`): MikroORM 9/9 x 2, Prisma 7+6 9/9 x 2, Prisma 6 on SQLite 9/9, Deepkit 9/9 x 2 (after one fix, 3.3), upper/db 9/9 x 2 (Go, `go test`). Total TS 63 tests, 0 failed. upper/db passes only because of a raw-driver workaround for Mongo transactions (3.5).

### 3.2 One-codebase test (main metric)

Files and lines that differ between SQLite and Mongo, counted at the end of the spike (Alert included). "Glue" means lines in one shared file that name the DB.

| | Repository code that differs | Entity / schema files that differ | Config / glue lines | Other DB-specific code |
|---|---|---|---|---|
| MikroORM | 0 (`common.ts`, 68 lines, shared; takes an id callback) | 2 files: `entities.sql.ts` 30 lines, `entities.mongo.ts` 33 lines (every entity is written twice: `_id` ObjectId plus serialized id on Mongo, `fieldName` snake_case on SQL) | 11 lines in `index.ts` | none |
| Prisma 7 (SQLite) + 6 (Mongo) | 0 (`common.ts`, 44 lines, shared; client cast to `unknown`, 3 client types) | 2 files: `sqlite.prisma` 60, `mongodb.prisma` 59 | 13 lines in `index.ts`, 2 in `sqlite.config.ts` | `postbuild.sh` 14 lines (copy the v6 runtime next to the Mongo client) |
| Prisma 6 on both | 0 | 2 files: `sqlite6.prisma` 61, `mongodb.prisma` 59 | `index6sqlite.ts` 27 (one DB per file) plus the Mongo branch | same `postbuild.sh` (6 more lines for the SQLite client) |
| Deepkit | 0 | 0 (`entities.ts`, 40 lines, one file for both) | 15 lines in `index.ts` (which adapter, connection string, setup branch) | none (but TypeScript 6 only, 3.4) |
| upper/db | 0 (`upperrepo.go`, 156 lines, shared; column `_id` used on SQLite too) | 0 (shared structs) | 32 lines in `open.go` name a DB | Mongo transaction repositories 28 lines (raw driver, only users and areas); SQLite DDL 10 lines; Mongo collection and index setup about 25 lines |

Reading it: Deepkit has no per-DB file at all. upper/db has no per-DB repository for ordinary calls but needs a second implementation of every repository method that must run inside a Mongo transaction. MikroORM needs the entity written twice. Prisma needs the schema written twice, and with Prisma 6 on both it still needs two schema files (4.2).

### 3.3 DX

Add the Alert entity with a relation (hand-written lines; generated files not counted):

| | Entity / schema lines | Repo lines | Files | Generator / schema step |
|---|---|---|---|---|
| MikroORM | 4 SQL + 4 Mongo (in the two entity files; measured earlier as 27 lines total, 3 files) | 12 | 3 | `schema.create()` |
| Prisma | 11 (SQLite) + 10 (Mongo) + 2 back-relations each | 4 | 3 | `prisma generate` with two CLI versions; `db push` |
| Deepkit | 7 | 11 | 2 | `db.migrate()` (schema sync) or `deepkit-sql migration:create` (SQL only) |
| upper/db | 6 (struct) | 19 (repo), 2 SQLite DDL lines, 1 Mongo index | 2 | none: DDL by hand |

Wrong field name `emial` (exact first line, `results-raw/typesafety-*.txt`):
- MikroORM: `Object literal may only specify known properties, and 'emial' does not exist in type 'FilterQuery<User>[] | RegExp | ...` (compile time).
- Prisma 6 on SQLite: `Object literal may only specify known properties, but 'emial' does not exist in type 'UserWhereInput'. Did you mean to write 'email'?` (compile time).
- Deepkit: a wrong field in `filter({ emial: "x" })` compiles with no error. A wrong value type (`email: 42`) fails: `Type 'number' is not assignable to type 'Condition<string> | undefined'`. A wrong `orderBy("emial")` fails: `Argument of type '"emial"' is not assignable to parameter of type 'FieldName<User>'`. At run time the wrong filter field throws: `No type found for path emial in User` (`typesafety-deepkit-runtime.txt`).
- upper/db: conditions are `db.Cond{"emial": ...}` strings, so there is no compile-time check (not run; follows from the API: keys are strings). Mongo would return no rows for an unknown field.

Relation loading on both DBs:
- MikroORM: `populate: ['user']` returned the loaded user on Mongo and SQL (from `data-layer.md` 3.4, Mongo; I did not run a populate probe on SQLite).
- Prisma: `include` returned the user on Mongo (`data-layer.md` 3.4); I did not run an include probe on SQLite.
- Deepkit: `joinWith("user")` loaded the user on SQLite and on Mongo with the same call (`results-raw/deepkit-relation-probe.txt`). Without the join, reading `user.email` throws: `Can not access User.email since class was not completely hydrated. Use 'await hydrateEntity(User)' to completely load it.`
- upper/db: no relation loading; a second query by id (the repository does it).

Transactions, tested the same way as the TypeORM probe (contract tests 7, 8, 9: commit, rollback leaves no user or area and frees the email, duplicate inside a transaction):
- MikroORM: `em.transactional()` works on both.
- Prisma: `$transaction` works on both.
- Deepkit: `database.transaction(cb)` rolled back on both, but on Mongo a duplicate key inside it hid the real error: the caller got `MongoDatabaseError: [251] Transaction with { txnNumber: 2 } has been aborted.` instead of the unique-violation error, so the typed `DuplicateEmailError` test failed (1 of 18). I drive the session by hand instead (`createSession()`, `useTransaction()`, `commit()` or `rollback()`, 6 lines in `index.ts`) and then 18/18 pass on both DBs.
- upper/db: SQLite `session.Tx()` works. On Mongo `Tx()` returns `upper: not supported by adapter` (`results-raw/probe-upper-mongo-tx.txt`; source S1). In addition every Mongo call uses `context.Background()` (S2), so a transaction session cannot be passed in. The spike runs Mongo transactions through the raw `mongo-go-driver` with separate repositories (3.2). Rollback works there (test passes).

### 3.4 Deepkit setup with Node 24 and TypeScript 7

Recorded exactly (S5, S7, S8).
1. Packages: `@deepkit/orm @deepkit/sqlite @deepkit/mongo @deepkit/type @deepkit/type-compiler` plus their peers (`@deepkit/core`, `bson`, `event`, `logger`, `injector`, `sql`, `stopwatch`, `app`), all 1.1.0. `better-sqlite3` 12.11.1 comes with `@deepkit/sqlite` and installed with a prebuilt binary on Node 24.
2. The type compiler patches the file `node_modules/typescript/lib/typescript.js` (via `deepkit-type-install`, run by a hook after install). The docs say: "automatically installs itself in `node_modules/typescript`", and "`deepkit-type-install` must be run if the local typescript version has been updated."
3. `tsconfig.json`: `"reflection": true` at top level (outside `compilerOptions`); for the `@entity.name(...)` class decorator `"experimentalDecorators": true` is needed (without it: `TS1238: Unable to resolve signature of class decorator ... ClassDecoratorContext<typeof User> is not assignable to parameter of type 'string'`).
4. TypeScript 7.1.2 does not work. `npm i typescript@7.1.2 @deepkit/type-compiler`, `deepkit-type-install` exits 0 and prints nothing, `tsc` compiles with exit 0, but `ReflectionClass.from(User).getPropertyNames()` prints `[]` for `class User { id!: string; email!: string }`. Observed: in 7.x `node_modules/typescript/lib/tsc.js` is an 849-byte file, so there is nothing to patch (that the compiler itself is a native binary is inferred, not checked) (0 occurrences of `deepkit_type_patch`). It fails silently: no error, empty types. With TypeScript 6.0.3 and 5.9.3 the same test prints `[ 'id', 'email' ]`. The `@deepkit/type-compiler` peer range is `typescript: *`, so npm does not warn. The docs page does not state supported TypeScript versions.
5. So the Deepkit spike is a separate package (`spikes/data-layer/deepkit`) built with TypeScript 6.0.3 and loaded by the TypeScript 7 bench from its compiled output. A real project would need its whole data-layer package on TypeScript 6 or 5.9, and `tsc` 7 (native) could not build it.
6. Migration CLI (`deepkit-sql`) needs `ts-node`, CommonJS output (`"module": "commonjs"`, `"moduleResolution": "node10"`) and `"ignoreDeprecations": "6.0"` in my test; it prints `Type computation took very long 247ms for User` style warnings on each run.
7. Ids: `id: MongoId & PrimaryKey = ""` gives a string id on SQLite (text) and an ObjectId on Mongo with the same class, but Deepkit does not generate it for a string primary key: the first test failed with `''` until the repository set an id. The repository now sets `newId()`.
8. No native upsert: the repository does `patchOne`, then `has()`, then `add()` (not atomic). Measured cost in 3.6.

### 3.5 upper/db with SQLite and Mongo

- SQLite driver (S3): `github.com/mattn/go-sqlite3`, imported by the adapter itself, cgo. `CGO_ENABLED=0 go build` succeeds but the program fails at run time: `Binary was compiled with 'CGO_ENABLED=0', go-sqlite3 requires cgo to work. This is a stub` (`results-raw/upper-cgo0-run.txt`). It does not build or run statically without cgo.
- Workaround, tested: open the DB yourself with `modernc.org/sqlite` v1.64.0 and pass it to `sqlite.New(*sql.DB)`; with `CGO_ENABLED=0` it opened, created a table, inserted and read through `Collection().Find().All()`, and `CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build` exit 0. The adapter code still imports mattn (as a blank import), so the binary contains both drivers; the contract suite itself ran only on mattn.
- Default logging prints a stack trace for every query slower than 100 to 200 ms and for every error, to stdout (`logger.go`: `defaultLogLevel LogLevel = LogLevelWarn`; S4). My first benchmark run filled the log with these, so the spike sets `db.LC().SetLevel(db.LogLevelFatal)`; that run was discarded and the whole latency run redone.
- No schema tool and no migration tool in the module (S4). DDL is written by hand for SQLite, and collections and indexes by the raw driver for Mongo.
- Upsert is `Exists()` then `Update` or `Insert` (two round trips, not atomic).
- The Mongo adapter needs MongoDB 4.4 or newer (S4).

### 3.6 Speed

SQLite (primary). Median latency in microseconds, interleaved, 5 runs x 1,000 rounds. In brackets: min..max of the per-run medians. Load was high; read ratios, not absolute values.

TS, SQLite:

| Candidate | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| Deepkit | 311 (297..363) | 487 (454..599) | 356 (336..431) | 725 (699..943) | 2592 (2384..3272) | 637 (602..766) |
| Prisma 7 | 436 (402..532) | 488 (440..610) | 610 (560..787) | 731 (689..1018) | 1101 (1073..1354) | 1454 (1372..1978) |
| MikroORM | 660 (635..773) | 820 (727..1031) | 724 (686..934) | 728 (668..926) | 2162 (2070..2917) | 1255 (1201..1713) |
| Prisma 6 | 682 (617..1270) | 1107 (1006..1791) | 1036 (896..1941) | 1232 (1058..2335) | 3550 (3254..5187) | 2736 (2116..5330) |

Go, SQLite (sqlc and GORM are references from the earlier spike, same process as upper/db):

| Candidate | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| sqlc | 31 (30..35) | 77 (76..84) | 92 (86..107) | 133 (130..144) | 402 (399..463) | 188 (178..210) |
| upper/db | 53 (49..65) | 38 (36..44) | 129 (121..151) | 185 (177..213) | 791 (786..950) | 249 (236..276) |
| GORM | 52 (48..66) | 106 (104..119) | 130 (125..150) | 173 (167..199) | 655 (648..788) | 269 (268..321) |

Memory and start-up on SQLite (not interleaved, load 22 to 29, rough ordering only): RSS MB median of 3: upper/db 33.4, sqlc 32.6; Deepkit 119.0, Prisma 6 124.5, MikroORM 158.9, Prisma 7 179.6. Cold start ms (mean, sd): upper/db 119 (64), sqlc 128 (111); Prisma 6 1253 (306), Prisma 7 1512 (341), Deepkit 1660 (677), MikroORM 3743 (1020). The sds are 20% to 40% of the means, so only the Go vs TypeScript gap and MikroORM being slowest are clear.

Mongo (secondary), same method:

| Candidate | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| MikroORM | 2494 (1925..4423) | 3179 (2489..5740) | 5005 (4004..9898) | 5221 (3914..10385) | 7796 (6124..16830) | 10673 (8049..23855) |
| Prisma 6.19 | 2858 (2109..4804) | 3647 (2753..6214) | 8851 (6326..18560) | 12249 (8330..27266) | 9348 (7329..17209) | 15223 (10461..32170) |
| Deepkit | 2518 (1714..5655) | 3965 (3055..6297) | 4084 (2994..7502) | 25698 (18706..41732) | 5075 (4203..9624) | 8863 (6256..20770) |
| upper/db (Go) | 1081 (618..1883) | 1143 (617..2026) | 3425 (2187..5510) | 4748 (3025..7874) | 4280 (2901..7338) | 5872 (3582..10913) |
| sqlc + GORM Go (shared raw-driver adapter) | 1067 to 1102 | 1267 to 1270 | 3326 to 3361 | 3583 to 3609 | 4122 to 4287 | 5866 to 6072 |

Mongo spread between runs is 2x to 3x (Docker VM on a loaded laptop), so differences under about 30% are not distinguishable. Mongo RSS MB: upper/db 30.3, Deepkit 54.9, MikroORM 125.4, Prisma 6.19 39.9. Prisma's Mongo RSS here (40) is far below the 140 measured earlier; I did not find out why. Mongo cold start ms: upper/db 171, Deepkit 815, Prisma 1963, MikroORM 1906 (not interleaved, loaded).

Observations:
- SQLite, TS: Deepkit has the lowest median on 3 of 6 ops (getById 311, insert 356, tx 637) and is within 1% of Prisma 7 on list-areas; it is slowest on list recent 200 (2592 vs Prisma 7 1101: 2.4x), the op that hydrates 200 rows. Prisma 7 is lowest on list recent 200.
- Prisma 6 (Rust engine) on SQLite is 1.5x to 3.2x slower than Prisma 7 on every op (3.7).
- Deepkit upsert on Mongo: 25.7 ms vs 5 ms for MikroORM (5x). Cause not investigated; the upsert is patch then check then add (3.4 item 8).
- Deepkit Mongo getById p99 was 9.45 s over the pooled samples (p95 35 ms): at least one multi-second stall in the 5,000 samples. I did not find the cause, and did not see it on SQLite.
- upper/db on SQLite: list-areas is the lowest of the three Go libraries (38 vs 77 sqlc) and list-recent is 2x slower than sqlc (791 vs 402). On Mongo upper/db upsert is 1.3x slower than the raw-driver `$set` upsert the others use, because it does the exists-then-update.

### 3.7 Prisma 6 vs 7 on SQLite

Question: should the team pin Prisma 6.19.3 for both DBs (one CLI, one client major)? All numbers below are SQLite; contract suite 9/9 on both.

| | Prisma 7.10.1 (adapter-better-sqlite3) | Prisma 6.19.3 (Rust engine) |
|---|---|---|
| getById us | 436 | 682 |
| list 20 areas us | 488 | 1107 |
| insert us | 610 | 1036 |
| upsert us | 731 | 1232 |
| list recent 200 us | 1101 | 3550 |
| tx user+area us | 1454 | 2736 |
| RSS MB | 179.6 | 124.5 |
| Cold start ms (mean, sd; loaded) | 1512 (341) | 1253 (306) |

Prisma 6 is slower on all six ops (1.5x to 3.2x), uses less memory (124.5 vs 179.6 MB; it does not load better-sqlite3 and the JS driver adapter layer; reason inferred, not measured). Cold start gap is inside the noise.

7-step SQLite scenario on 6.19.3 (`migrations/ts/prisma6-sqlite/run.sh`, `prisma migrate dev --create-only` then `migrate deploy`, seeded with 1,000 rows per table): same as on 7. The generated rename (step 3) is drop and add and fails on seeded data: `Error: P3018 ... Database error code: 1299 ... NOT NULL constraint failed: new_watch_areas.label`, then `P3009 migrate found failed migrations in the target database` until resolved. With the one-line hand edit (`RENAME COLUMN`) every step passes: counts stay 1000 per table, `fk_viol=0` at every step, rerun prints `No pending migrations to apply.`, `migrate status` prints `Database schema is up to date!`. Step 4 and 5 and 8 are generated "RedefineTables" with `PRAGMA defer_foreign_keys=ON; PRAGMA foreign_keys=OFF;`, the same shape as 7. No down migrations (not run, same tool behaviour as 7). The only differences I saw: the schema needs `url = "file:./mig.sqlite"` in the datasource and `prisma-client-js` as generator (v7 moved the URL to `prisma.config.ts`, S10).

One schema file for SQLite and Mongo on 6.19.3: no. Measured with `prisma validate` (S11, `results-raw/prisma6-provider-env.txt`):
- `provider = env("DB_PROVIDER")`: `error: A datasource must not use the env() function in the provider argument.` (P1012)
- two datasources: `You defined more than one datasource. This is not allowed yet because support for multiple databases has not been implemented yet.`
- the Mongo model (`@db.ObjectId`, `@default(auto())`) on a `sqlite` datasource: `Native type ObjectId is not supported for sqlite connector.` and `The current connector does not support the auto() function.`
So pinning 6 gives one CLI and one client major, but still two schema files and two generated clients (the ids differ: `@db.ObjectId` and `auto()` exist only on Mongo). Docs (S9): "MongoDB support for Prisma ORM v7 is coming in the near future." "In the meantime, please use Prisma ORM v6.19 (the latest v6 release) when working with MongoDB." and for Mongo "Currently, there are no plans to add support for Prisma Migrate". The coordinator found no support window for 6.x on Prisma pages (not re-checked by me).

### 3.8 Migrations (7-step scenario from `data-layer-migrations.md`)

SQLite, seeded with 1,000 rows per table. MikroORM and Prisma results are cited from `data-layer-migrations.md` (sections 3.1 to 3.3) and, for Prisma 6, 3.7 above.

| Step | MikroORM (cited) | Prisma 7 (cited) | Deepkit 1.1.0 (new) | upper/db (new) |
|---|---|---|---|---|
| 1 initial | auto | auto | auto (`deepkit-sql migration:create`), applied; FKs and 5 indexes right | no tool: hand-written DDL |
| 2 add nullable column | auto | auto | auto, `ALTER TABLE "quakes" ADD "depth_km" float NULL` | hand |
| 3 rename column | auto, `RENAME COLUMN`, data kept | drop and add, failed on 1,000 rows | auto as a table rebuild with `INSERT ... SELECT "name",...`: data kept, checksum equal | hand |
| 4 NOT NULL default (rebuild) | auto, kept | auto, kept | auto rebuild, kept; the default is applied to a new row (`2026-12-19 16:21:04`). Needs the type annotation `SQLite<{ defaultExpr: "current_timestamp" }>` | hand |
| 5 drop column | auto | auto, rebuild | auto rebuild, kept | hand |
| 6 roll back step 5 | auto down, failed on seeded data (1 line fixes) | not possible | `migration:down` failed: `NOT NULL constraint failed: watch_areas__temp_new__660.min_magnitude`; it left a table `watch_areas__temp_new__660` in the file (seen in `sqlite_master`) | no tool |
| 7 rerun | no-op | no-op | no-op (`migration:up` printed nothing to apply; version unchanged) | no tool |
| 8 parent rebuild | auto, kept, FK check 0 | auto, kept | auto, kept, `fk_viol=0` (the file turns `PRAGMA foreign_keys` off and on itself, outside a transaction) | hand |

Hand-written lines for steps 1 to 5 and 8: Deepkit 0 (one annotation for the default, which is a schema change); upper/db all of them. Deepkit's generated file name has one-minute resolution (`YYYYMMDD-HHmm.ts`), so three creates in a row gave the same name; the run script renames each file with a step prefix. Raw log: `migrations/ts/deepkit/out-seed.log`.

Mongo:
- Deepkit: `deepkit-sql migration:create` skips every database whose adapter is not an SQL adapter: `if (!(db.adapter instanceof SQLDatabaseAdapter)) continue;` (`@deepkit/sql/src/cli/migration-create-command.ts` line 66, read from the installed package). On Mongo the only schema step is `database.migrate()`, which creates collections and the indexes from the entity annotations (the contract suite uses it; unique email index works: duplicate test passes). Steps 2 to 8 have no tool: data changes are hand-written scripts. Not run beyond step 1.
- upper/db: no tool for either DB; collections and indexes by the raw driver. Same as the other Go stacks (golang-migrate would be the option, see `data-layer-migrations.md` 3.3).
- MikroORM, Prisma: as in `data-layer-migrations.md` 3.3 (MikroORM `migrations-mongodb` with hand-written files; Prisma `db push` only).

### 3.9 Switch cost: moving a running app from SQLite to Mongo

What the team must change, per candidate. Application and repository code: 0 lines in all five (the contract suite passes with only the adapter changing). Infra for all: a Mongo replica set (one node is enough; transactions need it; S9 for Prisma, same error with the raw driver in `data-layer.md` 3). Deepkit on a standalone `mongod` was not tested.

| | Data-layer files to change | Config | Schema / entities | Migrations to write | Other |
|---|---|---|---|---|---|
| MikroORM | `index.ts` branch (11 lines) | driver, `clientUrl`, `dbName`, entity list | rewrite 2 entity files for Mongo (33 lines; `_id` ObjectId plus serialized `id`) | install `@mikro-orm/migrations-mongodb`; SQL migration files do not carry over; Mongo migrations are hand-written (generator wrote an empty file) | one package for both, one CLI |
| Prisma 7 + 6 | `index.ts` (13 lines) | `datasourceUrl`; second generated client | rewrite the schema file (59 lines): `@db.ObjectId`, `@default(auto())`, `@map("_id")` | no `migrate` on Mongo, only `db push` | Prisma 6.19 CLI and runtime beside Prisma 7; `postbuild.sh` |
| Prisma 6 on both | `index.ts` | same | same rewrite (cannot share the file, 3.7) | same | one CLI, still two generated clients |
| Deepkit | `index.ts` (15 lines: adapter and URL) | `MongoDatabaseAdapter(url)` instead of `SQLiteDatabaseAdapter(path)` | none | no migration CLI for Mongo; `db.migrate()` only creates collections and indexes | stays on TypeScript 6 |
| upper/db | `open.go` (32 lines naming a DB) | `mongo.ConnectionURL` instead of `sqlite.ConnectionURL` | none (but Mongo setup of collections and indexes, about 25 lines, and the 10-line SQLite DDL are separate) | none for either DB | every repository used in a transaction needs a raw-driver twin (28 lines for users and areas; Alert, Quake not done) |

Data move (optional item): not done. I did not export the seeded SQLite data into Mongo for any candidate, so I have no measurement of how ids, dates and relations survive a move. Ids in this spike are 24-hex strings on both DBs and dates are `Date` or `time.Time` through every API, so a script that reads through the SQLite repositories and writes through the Mongo repositories should keep them; this is inferred, not tested.

## 4. Repo health

Cited from `docs/research/repo-health.md` (2026-12-19): mikro-orm/mikro-orm issue first response median 9.1 h, resolution 0.4 days median, PR closure 0.97, 70 releases in 12 months, absence factor 1, Scorecard 6.5; prisma/orm first response 50.6 h, PR closure 0.93, 44 releases, absence factor 1, Scorecard 6.8.

New, measured with `scripts/repo-health/health.py` unchanged on a custom repo list (`bench/onelib-health.sh`; same window and definitions as `repo-health.md`):

| Repo | Issue first response h (median / p90, n) | Issue resolution days (median / p90, n) | PR closure ratio | Releases or tags 12 mo | Last release | Absence factor | Scorecard |
|---|---|---|---|---|---|---|---|
| deepkit/deepkit-framework (renamed `marcj/deepkit`) | 13.7 / 6197.7 (n 78, 41 without response) | 447.6 / 1570.8 (95) | 1.00 | 1 | 2026-10-31 | 1 (top author 96.9% of 381 commits) | not scanned |
| upper/db | n 1 | none closed in window | 1.33 | 0 releases in window (11 tags in total) | v4.10.0 2025-03-09; Go proxy shows v4.19.8 on 2026-12-13 | 1 (2 authors, top 77.8% of 18 commits) | 2.9 |
| balderdashy/waterline | issues disabled | | 2.0 (n 1) | 0, last tag 2016-11-12 | | none (0 commits) | 2.9 |
| loopbackio/loopback-datasource-juggler | 64.8 (n 2) | none | 0.99 | 0, last tag 2017-03-13 | | 1 | not scanned |
| feathersjs/feathers | 92.3 / 974.1 (13) | 326.9 / 2210 (23) | 0.87 | 35 | 2026-12-17 | 2 | 5.5 |
| pubkey/rxdb | 40.9 / 190.4 (78) | 11.0 / 95.8 (79) | 0.96 | 31 | 2026-12-15 | 2 | 4.1 |
| payloadcms/payload | 16.3 / 146.1 (100, capped) | 50.1 / 410.3 (792) | 0.75 | 60 | 2026-12-16 | 6 | 4.7 |

Notes: upper/db GitHub shows no releases after v4.10.0 (2025-03-09), but the Go module proxy lists tag v4.19.8 on 2026-12-13, so the tags are not mirrored as GitHub releases; the health script counted tags only for the window. Repo issue counts for upper/db are tiny (1 sampled issue), so its response times are not measurable. Deepkit: one release in 12 months (the 1.1.0 line, 2026-10-31), issues answered fast when answered (median 13.7 h) but 41 of 78 sampled issues got no response, and 96.9% of the commits are by one author. `data-layer.md` 3.1 lists `@deepkit` as not built before this spike.

## 5. Data favors

- One-codebase test (metric 1): "Data favors Deepkit because it needs 0 per-DB files and 15 glue lines (one `entities.ts` of 40 lines, one repository file), where MikroORM needs 2 entity files (63 lines) plus 11 glue lines, Prisma 2 schema files (119 to 120 lines) plus a 14-line postbuild, and upper/db 0 repository files but 32 DB-naming lines in `open.go` plus a 28-line raw-driver copy of the repositories that run in Mongo transactions." One condition: Deepkit works only with TypeScript 6.0.3 or 5.9.3 in this test, not 7.1.2.
- Works with the TypeScript version the team already uses (7.1.2): "Data favors MikroORM and Prisma because Deepkit's type compiler produced empty runtime types on 7.1.2 (`getPropertyNames()` printed `[]`) without any error."
- SQLite speed, TS: "Data favors Deepkit on getById, insert and transaction (311, 356, 637 us), Prisma 7 on list-recent-200 (1101 us vs 2592 Deepkit and 2162 MikroORM); MikroORM was slowest on getById (660 us vs 311 Deepkit); Prisma 6 was the slowest overall (1.5x to 3.2x Prisma 7)." These are medians of interleaved rounds, spread between runs 5% to 30%.
- SQLite speed, Go: "Data favors sqlc over upper/db on getById (31 vs 53 us), list-recent (402 vs 791 us) and insert (92 vs 129); upper/db is lowest on list-areas (38 vs 77); upper/db is within 2% of GORM on getById and insert."
- Memory on SQLite: "Data favors Go because RSS was 33 MB for upper/db against 119 to 180 MB for the TS candidates; among TS, Deepkit used the least (119.0) and Prisma 7 the most (179.6)." Not interleaved, loaded machine.
- Mongo transactions through the library (secondary): "Data favors MikroORM and Prisma because their transaction APIs worked on Mongo as on SQLite; Deepkit's `transaction()` rolled back but hid a unique-key error behind `Transaction ... has been aborted` (fixed by driving the session by hand); upper/db has no Mongo transaction at all (`ErrNotSupportedByAdapter`)."
- Migrations on SQLite: "Data favors MikroORM and Deepkit because both generated steps 1 to 5 and 8 with 0 hand lines and kept data on 1,000 rows; Deepkit's generated down for step 5 failed on seeded data and left a temp table, MikroORM's failed with one line to fix; Prisma needs a hand-written rename on 6.19.3 as on 7; upper/db has no tool."
- Migrations on Mongo: "No difference found: no candidate generates Mongo migrations; MikroORM has a hand-written migration runner with a history collection, Prisma has `db push`, Deepkit has `db.migrate()` for collections and indexes, upper/db has nothing."
- Relation loading on both DBs: "Data favors MikroORM, Prisma and Deepkit because each loaded the relation on SQLite and Mongo with the same call (`populate`, `include`, `joinWith`); upper/db has none."
- Compile-time safety: "Data favors MikroORM and Prisma because a wrong field name in a filter failed to compile; Deepkit failed to compile only for a wrong value type and a wrong `orderBy` field, not for a wrong filter field (that threw at run time); upper/db uses string keys."
- Pinning Prisma 6 for both DBs: "Data favors not pinning for speed (6.19.3 is 1.5x to 3.2x slower than 7 on SQLite) and shows pinning does not give one schema file: `provider = env(...)` and two datasources are rejected, and `@db.ObjectId` is invalid on SQLite; it does give one CLI and one client major, and the 7-step SQLite migration scenario behaved the same."
- Go without cgo: "Data favors a modernc driver passed to `sqlite.New(*sql.DB)` if `CGO_ENABLED=0` matters, because the adapter's default mattn driver compiled with `CGO_ENABLED=0` but failed at run time with `go-sqlite3 requires cgo to work`."

## 6. Open questions and limits

- The machine was shared and loaded (load average 11 to 33 on 8 CPUs, Docker Mongo limited to 2 CPUs). Latency ratios are fair because rounds alternate; absolute numbers are 1.5x to 2x higher than in `data-layer.md`. RSS and cold start were not interleaved and are inflated; Go cold start was 119 to 171 ms against 39 to 59 ms earlier. Rerun these on a quiet machine before quoting.
- Deepkit Mongo p99 getById of 9.45 s (one or more stalls) and 5x slower upsert were not diagnosed.
- Deepkit on TypeScript 7: only the type-reflection test was run (empty types), not the ORM. Whether a Deepkit release or a different install path supports TypeScript 7 was not searched beyond the docs page and the package metadata.
- Deepkit on standalone `mongod` (no replica set) was not tested; Deepkit Mongo migration steps 2 to 8 were not run (no tool).
- upper/db: Alert and Quake repositories have no raw-driver transaction twin (the spike only needs users and areas); only the contract suite ran on mattn, the modernc path was a smoke test. The 7-step scenario is not applicable (no tool); I did not hand-write the SQL steps.
- MikroORM, Prisma 7 + 6 results for migrations, relation loading and Mongo gates are cited from earlier spikes, not rerun, except the contract suite and the latency harness.
- Prisma 6 on SQLite down migrations and `migrate dev` without `--create-only` were not run.
- The data-move check (SQLite to Mongo) was skipped.
- Typed Go wrong-field check for upper/db was not run (string keys; stated as inferred).
- Postgres: not built, as instructed.
- Cleanup: container `one-mongo` is removed at the end; no other containers were started.

## Reviewer notes (main session, 2026-12-20)

- Deepkit on TypeScript 7 rechecked from scratch in a temp folder: `typescript@7.1.2` + `@deepkit/type` + `@deepkit/type-compiler`, `deepkit-type-install` exit 0, `tsc` exit 0, `ReflectionClass.from(User).getProperties()` printed `[]`. Same files on `typescript@6.0.3` printed `["id","email"]`. Confirms the report: Deepkit's reflection silently does nothing on TS 7.
- Absolute latencies in this report are higher than in data-layer.md (load average 11 to 33). Compare ratios within this report only.
