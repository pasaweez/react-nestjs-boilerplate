# Sources: data layer

Fetch date for every entry: 2026-12-19. Docs below were read as raw files from the library repositories with `gh api -H "Accept: application/vnd.github.raw"` (exact text, not a summarising fetch), except S1 which came through WebFetch (summary tool; its quotes are marked). Versions measured are in `docs/research/data-layer.md`.

## S1. MongoDB manual, Transactions
- URL: https://www.mongodb.com/docs/manual/core/transactions/ (WebFetch, quotes as returned)
- Quotes: section "Transactions and Atomicity": "MongoDB supports distributed transactions, including transactions on replica sets and sharded clusters." Section "Storage Engines": "Transactions are supported on replica sets and sharded clusters where:". The page never mentions standalone deployments (the fetch tool said so).
- Used for: why Mongo runs as a single-node replica set in our spikes. Confirmed by our own test (standalone mongod: transaction fails, see report section 3.4).

## S2. Prisma docs, MongoDB (v7 page)
- URL: https://github.com/prisma/docs/blob/main/apps/docs/content/docs/orm/v7/core-concepts/supported-databases/mongodb.mdx
- Quotes: banner: "**MongoDB support for Prisma ORM v7 is coming in the near future.** In the meantime, please use **Prisma ORM v6.19** (the latest v6 release) when working with MongoDB." Section "Enabling replication": "When using transactions, MongoDB requires replication of your data set to be enabled." and "Note that it is still possible to use a single database, by creating a replica set with only one node in it." Section list: "use [`db push`] to push changes in your schema to the database".
- Used for: Prisma 6.19 for Mongo plus Prisma 7 for SQL (two clients); replica-set requirement; `db push` as the Mongo schema path.

## S3. MikroORM docs, Usage with MongoDB
- URL: https://github.com/mikro-orm/mikro-orm/blob/master/docs/docs/usage-with-mongo.md
- Quotes: "MongoDB driver supports transactions. To use transactions, there are several things you need to respect:" / "you need to use replica set" / "implicit transactions are disabled by default" / "you need to explicitly create all collections before working with them". Also: "Only `_id: ObjectId` will be saved in the database. `id: string` is virtual and is also optional."
- Used for: Mongo gates (transactions, ID mapping). Entities for Mongo differ from SQL (`_id` + `serializedPrimaryKey`).

## S4. MikroORM docs, Migrations
- URL: https://github.com/mikro-orm/mikro-orm/blob/master/docs/docs/migrations.md, section "MongoDB support"
- Quotes: "Migrations for MongoDB use a separate package: `@mikro-orm/migrations-mongodb`, and should be otherwise compatible with the current CLI commands." and "The default options for `Migrator` will use transactions, and those impose some additional requirements in mongo, namely the collections need to exist upfront, and you need to run a replicaset."
- Used for: migration workflow count (two packages). Not executed in our spike (we used `orm.schema.create()`).

## S5. TypeORM docs, MongoDB
- URL: https://github.com/typeorm/typeorm/blob/master/apps/website/docs/drivers/mongodb.md
- Quote: "You can use the majority of methods inside the `EntityManager` (except for RDBMS-specific, like `query` and `transaction`)."
- Used for: our measured finding that `dataSource.transaction()` on Mongo runs but does not roll back (report 3.4).

## S6. sqlc docs, Database and language support
- URL: https://github.com/sqlc-dev/sqlc/blob/main/docs/reference/language-support.md
- Quote (table row): "| Go         | (built-in)                                                             | Stable | Stable     | Beta   | Beta       | Beta   | Beta    | Beta       |" under header "| Language | Plugin | MySQL | PostgreSQL | SQLite | ClickHouse | DuckDB | Spanner | SQL Server |". So Go: PostgreSQL Stable, SQLite Beta. No MongoDB column.
- URL: https://github.com/sqlc-dev/sqlc/blob/main/docs/reference/config.md, key `engine`: "One of `postgresql`, `mysql` or `sqlite`."
- Used for: sqlc supports Postgres and SQLite (SQLite is Beta), not Mongo.

## S7. GORM docs, Connecting to a database
- URL: https://github.com/go-gorm/gorm.io/blob/master/pages/docs/connecting_to_the_database.md
- Quote: "GORM officially supports the databases MySQL, PostgreSQL, GaussDB, SQLite, SQL Server TiDB, and Oracle Database". No MongoDB.
- URL: https://github.com/go-gorm/gorm.io/blob/master/pages/docs/transactions.md, section "Disable Default Transaction". Quote: "GORM perform write (create/update/delete) operations run inside a transaction to ensure data consistency, you can disable it during initialization if it is not required, you will gain about 30%+ performance improvement after that".
- Used for: support matrix; likely reason GORM insert/upsert medians on Postgres are about 2x the other Go libraries (inferred; `SkipDefaultTransaction` not tested).

## S8. ent docs, Supported Dialects
- URL: https://github.com/ent/ent/blob/master/doc/md/dialects.md
- Headings: "## MySQL", "## MariaDB", "## PostgreSQL", "## SQLite", "## Gremlin". Quote: "Gremlin does not support migration nor indexes, and **<ins>it's considered experimental</ins>**." No MongoDB.

## S9. bun README
- URL: https://github.com/uptrace/bun/blob/master/README.md
- Quote: "**Lightweight, SQL-first Golang ORM for PostgreSQL, MySQL, MSSQL, SQLite, and Oracle**". No MongoDB.

## S10. Measured, not quoted
Everything else in the report (switch test, latency, concurrency, RSS, cold start, DX counts, type-safety errors, Mongo gate probes) is our own measurement. Raw files: `spikes/data-layer/results-raw/`, summary: `results/data-layer-2026-12-19.json`.
