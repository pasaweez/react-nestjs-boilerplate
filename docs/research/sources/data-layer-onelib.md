# Sources: data-layer-onelib

Fetch date for every entry: 2026-12-19 and 2026-12-20 (the run crossed midnight UTC+7; entries say which). Quotes marked "WebFetch" came from the page through the WebFetch tool, which returns a model-written extract with quoted passages; the quoted sentences are the ones the page returned, I did not re-open the page in a browser. Quotes marked "source" are copied from files on disk (module cache or npm tarball) and are exact.

## S1. upper/db v4.19.8, Mongo adapter, `database.go` (source)

- URL / path: `github.com/upper/db/v4@v4.19.8/adapter/mongo/database.go` (Go module proxy, `https://proxy.golang.org/github.com/upper/db/v4/@latest` returned `{"Version":"v4.19.8","Time":"2026-12-13T19:33:06Z"...}`, fetched 2026-12-20).
- Quote, `func (s *Source) Tx`: `return db.ErrNotSupportedByAdapter`. Same for `TxContext`.
- Quote, `func (s *Source) SQL() db.SQL`: `// Not supported` then `panic("sql builder is not supported by mongodb")`.
- Used for: transactions and SQL-builder features are not available on Mongo through upper/db (data-layer-onelib.md section 3.5).

## S2. upper/db v4.19.8, Mongo adapter, `collection.go` and `result.go` (source)

- Path: `adapter/mongo/collection.go`, `func (col *Collection) Insert`: `ctx := context.Background()` then `res, err := col.collection.InsertOne(ctx, item)`. `adapter/mongo/result.go`, `func (r *resultQuery) query()`: `ctx := context.Background()`. The same line starts `Delete`, `Update`, `Count` and `Next`.
- Used for: every Mongo call ignores the session context, so a Mongo transaction session cannot reach upper/db calls.

## S3. upper/db v4.19.8, SQLite adapter `adapter/sqlite/database.go` and `go.mod` (source)

- Quote: `_ "github.com/mattn/go-sqlite3" // SQLite3 driver.` (import in the adapter). `go.mod`: `github.com/mattn/go-sqlite3 v1.14.53`, `go.mongodb.org/mongo-driver/v2 v2.10.1`, `go 1.25.0`.
- Used for: which SQLite driver; the adapter needs cgo.

## S4. upper/db README and logger (source)

- `README.md` lists adapters: `* [MongoDB](https://upper.io/v4/adapter/mongo) ([driver migration guide](adapter/mongo/driver-v2.md))` and `* [SQLite](https://upper.io/v4/adapter/sqlite)`. The adapter README: `The adapter requires MongoDB 4.4 or newer.`
- `logger.go`: `defaultLogLevel LogLevel = LogLevelWarn`; `internal/sqladapter/session.go`: `slowQueryThreshold          = time.Millisecond * 200`; `errors.go`: ``ErrWarnSlowQuery            = errors.New(`upper: slow query`)``.
- Used for: default logging prints slow queries with a stack trace; the bench sets the level to Fatal.
- The README contains no schema or migration tool (searched for "migrat": only the two "driver migration guide" links).

## S5. Deepkit: runtime types, getting started (WebFetch)

- URL: https://deepkit.io/documentation/runtime-types/getting-started (fetched 2026-12-19).
- Quotes: `npm install --save @deepkit/type` and `npm install --save-dev @deepkit/type-compiler typescript ts-node`; the type compiler "automatically installs itself in `node_modules/typescript`"; fallback `node_modules/.bin/deepkit-type-install`; `It must be set "reflection": true in the tsconfig.json file to enable it.` (top level of tsconfig, outside `compilerOptions`); `"experimentalDecorators": true` is "not strictly necessary to work with `@deepkit/type`"; `deepkit-type-install must be run if the local typescript version has been updated.`
- The page does not state which TypeScript versions are supported (WebFetch said so explicitly).
- Used for: setup steps recorded in section 3.4.

## S6. Deepkit ORM documentation (WebFetch)

- URL: https://deepkit.io/documentation/orm (fetched 2026-12-19).
- Quote: `you can easily switch between different database engines, like MySQL, PostgreSQL, or SQLite`; `The ORM is built on top of Deepkit's Runtime Type System`. The body text does not name MongoDB (only a `mongo` package link in the sidebar). Migrations and upsert are not described on this page.
- Used for: Deepkit claims engine switching; Mongo support is shown by the `@deepkit/mongo` package (S7), not by this page.

## S7. npm registry (measured, `npm view`, 2026-12-20)

- `@deepkit/orm`, `@deepkit/sqlite`, `@deepkit/mongo`, `@deepkit/type`, `@deepkit/type-compiler` all `1.1.0`, modified 2026-10-31 (orm 21:39Z, type-compiler 21:42Z). `@deepkit/type-compiler` peerDependencies `{"typescript":"*"}`; dependencies `@deepkit/type-spec`, `@marcj/ts-clone-node`. `@deepkit/sqlite` dependencies `better-sqlite3 ^12.11.1`. `typescript` dist-tag `latest` is `7.1.2`; the newest 6.x is `6.0.3`; newest 5.x is `5.9.3`.
- Used for: versions; the type-compiler declares no TypeScript upper bound.

## S8. Deepkit install on TypeScript 7.1.2 (measured)

- Directory `/tmp/dk-probe7` (throwaway): `npm i @deepkit/type @deepkit/type-compiler typescript@7.1.2`, `deepkit-type-install` (exit 0), `tsc -p .` (exit 0), then `ReflectionClass.from(User).getPropertyNames()` printed `[]` for `class User { id!: string; email!: string }`. `node_modules/typescript/lib/tsc.js` is 849 bytes and contains 0 occurrences of `deepkit_type_patch`. The same steps with `typescript@6.0.3` and `5.9.3` printed `[ 'id', 'email' ]` and `typescript.js` contains the patch (2 occurrences).
- Used for: Deepkit does not work on TypeScript 7 (silently: no error, no types).

## S9. Prisma docs: MongoDB (WebFetch)

- URL: https://www.prisma.io/docs/orm/core-concepts/supported-databases/mongodb (fetched 2026-12-20).
- Quotes: `MongoDB support for Prisma ORM v7 is coming in the near future.` `In the meantime, please use Prisma ORM v6.19 (the latest v6 release) when working with MongoDB.` `Currently, there are no plans to add support for Prisma Migrate` (for MongoDB); `Management of @unique indexes is realized through db push.` `MongoDB only allows you to start a transaction on a replica set.` `Note that it is still possible to use a single database, by creating a replica set with only one node in it.`

## S10. Prisma docs: schema reference (WebFetch)

- URL: https://www.prisma.io/docs/orm/reference/prisma-schema-reference (fetched 2026-12-20; the extract covered the first 100,000 of 139,875 characters).
- Quotes: provider type is `String (postgresql, mysql, sqlite, sqlserver, mongodb, cockroachdb)`, "Specifies the database connector to use."; `You can only have **one** datasource block in a schema.`; `Connection URLs (url, directUrl, shadowDatabaseUrl) are configured in prisma.config.ts, not in the schema file.` (this is the v7 page). The page does not say whether `provider` may come from `env()`.

## S11. Prisma 6.19.3 validation errors (measured, 2026-12-20)

- Raw output: `spikes/data-layer/results-raw/prisma6-provider-env.txt`. Quotes: `A datasource must not use the env() function in the provider argument.` (error P1012); `You defined more than one datasource. This is not allowed yet because support for multiple databases has not been implemented yet.`; `Native type ObjectId is not supported for sqlite connector.`; `The current connector does not support the auto() function.`
- Used for: Prisma 6 cannot share one schema file between SQLite and MongoDB.

## S12. Other candidates checked (npm registry and GitHub API, 2026-12-20)

- npm `time.modified`: waterline 2026-11-16, sails-mongo 2024-09-12, sails-sqlite 2026-10-29 (0.2.8), loopback-datasource-juggler 2026-12-10, loopback-connector-mongodb 2026-12-15, loopback-connector-sqlite3 2024-07-09, jugglingdb 2022-06-19, @feathersjs/mongodb 2026-12-17, @feathersjs/knex 2026-12-17, rxdb 2026-12-15, @payloadcms/db-sqlite 2026-12-19. `types` field present for loopback-datasource-juggler, @loopback/repository, rxdb, @payloadcms/db-sqlite; empty for waterline, sails-mongo, sails-sqlite, @feathersjs/mongodb, @feathersjs/knex.
- `https://raw.githubusercontent.com/sailscastshq/sails-sqlite/main/README.md` line 3: `Production-ready SQLite adapter for Sails.js/Waterline with advanced performance optimizations`.
- GitHub API `repos/gogf/gf/contents/contrib/drivers`: `clickhouse dm gaussdb mariadb mssql mysql oceanbase oracle pgsql sqlite sqlitecgo tidb` (no mongo). GitHub README text search (count of "mongo"): go-rel/rel 0, gogf/gf 0, go-xorm/xorm 0, beego/beego 0, gobuffalo/pop 0, goqu 0, sqlx 0, ent 0, go-gorm/gorm 0; kamva/mgm and qiniu/qmgo are Mongo-only.
- Repo health for the new repos: `results/onelib-repo-health-2026-12-20.json` (made by `scripts/repo-health/health.py` unchanged, on a different repo list; see report section 4).

## S13. Measured results (files)

- Raw runs: `spikes/data-layer/results-raw/onelib-*`; migration logs: `spikes/data-layer/migrations/ts/deepkit/out-seed.log`, `.../prisma6-sqlite/out-seed.log` and `out-hand.log`.
