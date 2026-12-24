# packages/db
Data layer: Kysely on better-sqlite3. Exports `createDb(file)`, `createRepos(db)` and the entity types.

## Where things go
- One folder per entity in `src/<entity>/`: `<entity>.entity.ts` (table interface and row types), `<entity>.repository.ts` (interface only), `<entity>.sqlite.ts` (adapter), `<entity>.repository.test.ts`.
- Add the table to `src/database.ts` and the repository to `createRepos` in `src/index.ts`.
- Migrations are plain SQL in `migrations/sqlite/NNNN_<name>.sql`. `createDb` runs `0001_init.sql`; add new files to the loader in `src/index.ts`.

## Must not
- Import from `apps/*`.
