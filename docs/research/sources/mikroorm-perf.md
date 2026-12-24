# Sources: mikroorm-perf

Fetch date for every entry: 2026-12-19. Project: react-nestjs-boilerplate. Version pins: @mikro-orm/* 7.2.16, kysely 0.29.10, better-sqlite3 13.2.0 (`npm view` on 2026-12-19 returned the same versions as latest). Docs are the `docs/versioned_docs/version-7.2/` files of mikro-orm/mikro-orm, branch master, fetched from raw.githubusercontent.com; copies are in `spikes/mikroorm-perf/raw/` (gitignored). Source-code entries are files from the installed packages in `spikes/mikroorm-perf/node_modules/`.

## 1. MikroORM docs: Using Kysely (kysely.md)

URL: https://github.com/mikro-orm/mikro-orm/blob/master/docs/versioned_docs/version-7.2/kysely.md (raw: https://raw.githubusercontent.com/mikro-orm/mikro-orm/master/docs/versioned_docs/version-7.2/kysely.md)

Quotes:
- Section "Getting a Kysely Instance": "By default, this gives you a raw Kysely instance without the MikroORM plugin. To enable MikroORM-aware features like entity/property name mapping, hook processing, and value conversion, pass a configuration object:"
- Section "Transaction Context": "`getKysely()` automatically uses the EntityManager's current transaction context. When called inside `em.transactional(...)` (or after `em.begin()`), the returned Kysely instance is bound to the active transaction"
- Section "Plugin Options", `convertValues`: "When enabled, the plugin uses MikroORM's type system to convert query parameters and result values."

Used for: variants 4 (`em.getKysely()` without and with plugin options) and the transaction variant.

## 2. MikroORM source: SqlEntityManager.js `getKysely`

Path: `node_modules/@mikro-orm/sql/SqlEntityManager.js`, lines 46-58.

Quotes:
- "let kysely = ctx ?? this.getConnection(options.type).getClient();"
- "kysely = kysely.withPlugin(new MikroKyselyPlugin(this, options));" (only inside the `if` that tests `columnNamingStrategy`, `tableNamingStrategy`, `processOnCreateHooks`, `processOnUpdateHooks`, `convertValues`)

Used for: explaining why `em.getKysely()` with no options is the same client object that MikroORM itself uses, and why the plugin options add cost.

## 3. MikroORM source: SqliteConnection.js (better-sqlite3 plus Kysely under MikroORM)

Path: `node_modules/@mikro-orm/sqlite/SqliteConnection.js`.

Quotes:
- "this.database = new Database(dbName, options);"
- "return new SqliteDialect({" (imported as `import { SqliteDialect } from 'kysely';`)

Path: `node_modules/@mikro-orm/sqlite/package.json`, "dependencies": `"@mikro-orm/sql": "7.2.16"`, `"better-sqlite3": "13.2.0"`, `"kysely": "0.29.10"`.

Used for: proving MikroORM on SQLite runs on the same Kysely SqliteDialect and the same better-sqlite3 as the plain Kysely candidate, so the gap is not a different driver.

## 4. MikroORM docs: Disabling identity map (entity-manager.md)

URL: https://raw.githubusercontent.com/mikro-orm/mikro-orm/master/docs/versioned_docs/version-7.2/entity-manager.md

Quotes (section "Disabling identity map and change set tracking"):
- "Sometimes you might want to disable identity map and change set tracking for some query. This is possible via `disableIdentityMap` option. Behind the scenes, it will create new context, load the entities inside that, and clear it afterwards, so the main identity map will stay clean."
- "Keep in mind that this can also have [negative effect on the performance]"

Used for: variant 2. It says entities are still loaded (hydrated) in a new context, which matches the measured "no gain".

## 5. MikroORM docs: Partial loading (entity-manager.md)

Same URL as entry 4. Section "Partial loading": "To fetch only some database columns, you can use the `fields` option:" then `const author = await em.findOne(Author, '...', { fields: ['name', 'born'] });` and "console.log(author.id); // PK is always selected".

Used for: variant "mo-fields-native".

## 6. MikroORM source: EntityManager.d.ts `insert` and `FindOptions`

Path: `node_modules/@mikro-orm/core/EntityManager.d.ts` line 348: "Fires native insert query. Calling this has no side effects on the context (identity map)." Path: `node_modules/@mikro-orm/core/drivers/IDatabaseDriver.d.ts` lines 214-215: `convertCustomTypes?: boolean; disableIdentityMap?: boolean;` in `FindOptions`. A search of `core/EntityManager.js`, `core/drivers/*.d.ts`, `core/utils/Configuration.d.ts` for "lean" found no lean/plain-result option (no hit relevant to results).

Used for: native writes in variant "mo-fields-native"; statement that MikroORM 7.2.16 has no `lean` option for `em.find` (checked by search, not by a doc statement).

## 7. MikroORM docs: QueryBuilder execute (query-builder.md)

URL: https://raw.githubusercontent.com/mikro-orm/mikro-orm/master/docs/versioned_docs/version-7.2/query-builder.md

Quotes (section "Executing the Query" and "Execute Options"):
- "The `execute()` method runs the query and returns raw results (plain objects). The first parameter controls the result format:"
- "mapResults?: boolean;   // map column names to property names (default: true)"
- "rawResults?: boolean;   // return raw database values without transformation (default: false)"

Used for: variant 3. The spike uses `execute('all')` / `execute('get')` with the defaults (`mapResults: true`); `rawResults` was not used.

## 8. MikroORM docs: SQLite driver (usage-with-sqlite.md)

URL: https://raw.githubusercontent.com/mikro-orm/mikro-orm/master/docs/versioned_docs/version-7.2/usage-with-sqlite.md

Quote (section "Using `better-sqlite3`"): "The `@mikro-orm/sqlite` package uses [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) — the fastest SQLite binding for Node.js."

Used for: driver identity.

## 9. MikroORM docs: Using MikroORM with MongoDB (usage-with-mongo.md)

URL: https://raw.githubusercontent.com/mikro-orm/mikro-orm/master/docs/versioned_docs/version-7.2/usage-with-mongo.md

Quotes:
- "To access driver specific methods like `em.aggregate()` you need to specify the driver type when calling `MikroORM.init<D>()`."
- (native methods section) "Those methods execute native driver methods like Mongo's `insertOne/updateMany/deleteMany` collection methods respectively. This is common interface for all drivers, so for MySQL driver, it will fire native SQL queries. Keep in mind that they do not hydrate results to entities, and they do not trigger lifecycle hooks."

Used for: the Mongo availability answer.

## 10. MikroORM source: MongoEntityManager.d.ts

Path: `node_modules/@mikro-orm/mongodb/MongoEntityManager.d.ts`. Members declared: `aggregate`, `streamAggregate`, `stream`, `getCollection<T extends Document>(entityOrCollectionName: EntityName<T> | string): Collection<T>`, `countBy`, `getRepository`, `begin`, `transactional`. No `getKysely` and no `createQueryBuilder`. Both exist only in `node_modules/@mikro-orm/sql/SqlEntityManager.d.ts` (`createQueryBuilder`, `qb`, `getKysely`). The runtime check `src/mongo-api-check.mjs` (no server, `connect: false`) confirmed: `getKysely` false, `createQueryBuilder`/`qb` false, `insert` true, `upsert` true, `getCollection` true, `find`/`findOne` true.

Used for: Mongo availability table.

## 11. MikroORM docs: Identity map, fork and RequestContext (identity-map.md)

URL: https://raw.githubusercontent.com/mikro-orm/mikro-orm/master/docs/versioned_docs/version-7.2/identity-map.md

Quotes: "With `fork()` method you can simply get clean entity manager with its own context and identity map:" and "MikroORM will always use request specific (forked) entity manager if available, so all you need to do is to create new request context preferably as a middleware:"

Used for: explaining why the default variant calls `fork()` per operation, and the "no fork" variant uses the global `em`.

## 12. Spike inputs from this repo

- `docs/research/data-layer.md` (rows "MikroORM" in the SQLite latency table: 321 us getById, 1489 us list recent; Kysely 88 and 338; measured 2026-12-19).
- `docs/research/repo-health.md`, row mikro-orm/mikro-orm (cited in the report).
- `spikes/data-layer/ts/src/mikroorm/{common,entities.sql,index}.ts`, `.../kysely/{common,sqlite}.ts`, `.../bench/{main,ops,data}.ts`, `.../mongo/raw-mongo.ts` (copied or counted; not edited).
