# src/database
Global module providing the Kysely instance under the `DB` token. It runs the SQL in `migrations/`.

## Where things go
- `database.ts`: the `Database` interface (one line per table) and the `DB` token.
- `migrations/NNNN_<name>.sql`: plain SQL. `database.module.ts` runs `0001_init.sql`; add new files to the loader there.
- Entities and repositories live in their feature folder, not here.

## Must not
- Import from feature services or controllers.
