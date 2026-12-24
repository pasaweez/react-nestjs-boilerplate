# core-p1: user.created atomicity and Prisma multi-file schema

Throwaway prototype, run 2026-12-22. Raw output is in `logs/`. Code is in `app/`.

Versions: Node 24.20.0, pnpm 11.25.0, better-auth 1.7.31, @better-auth/prisma-adapter 1.7.31, prisma / @prisma/client / @prisma/adapter-better-sqlite3 7.10.1, better-sqlite3 13.2.0.

Setup (in `app/`):

```sh
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
corepack pnpm install
export DATABASE_URL=file:$PWD/data/base.db
npx prisma migrate dev --name init && npx prisma generate
```

The scripts copy `data/base.db` (or `data/trigger.db`) to a fresh file per run.

## Data favors

- **Q1:** a SQLite `AFTER INSERT` trigger on `user`, with Better Auth left at `transaction: false`. Every Prisma migration that rebuilds `user` or `OutboxEvent` must `DROP TRIGGER` first and `CREATE TRIGGER` last, with a test that the trigger exists. It beats the atomic hook (`transaction: true` + `before`) because that hook failed 155 of 200 concurrent sign-ups at default options, took 9.0 s against 2.8 s with raised limits, and does not cover every create path.
- **Q2:** multi-file schema works, nested `examples/` included. Use a scalar `ownerId` with no relation and no hand-added FK.
- **Separate risk (affects K3 and E5):** Prisma 7 + the better-sqlite3 adapter does not isolate an open transaction from other queries on the same client.

## Q1a. Source (read, paths under `node_modules/.pnpm/<pkg>/node_modules/`)

- `better-auth/dist/api/routes/sign-up.mjs:144` wraps sign-up: `return runWithTransaction(ctx.context.adapter, async () => {`.
- `@better-auth/prisma-adapter/dist/index.mjs:484`: `transaction: config.transaction ?? false ? (cb) => prisma.$transaction((tx) => {...}) : false`. Off by default.
- `better-auth/dist/db/with-hooks.mjs:11-22`: `create.before` is awaited inline, before the insert at `:26` (`(await getCurrentAdapter(adapter)).create(...)`), so it is inside the transaction.
- `with-hooks.mjs:33-34`: `create.after` goes through `queueAfterTransactionHook`.
- `@better-auth/core/dist/context/transaction.mjs:145,162`: queued hooks are pushed to `pendingHooks` and run after `adapter.transaction` (`:82`) returns. So `after` is never atomic.
- `transaction.mjs:23`: `getCurrentAdapter(fallback)` returns the transaction-scoped **Better Auth adapter**, not a Prisma `tx`. It is exported from `better-auth`. It can only write models that Better Auth knows, so `outboxEvent` must be declared in a plugin `schema`. No raw Prisma `tx` is exposed to hooks.

## Q1b, c. Observed (`node q1.ts <variant> <mode>`, `logs/q1-matrix.log`)

`dupKey`: a row with the same `eventKey` is seeded first. `accountFail`: `account.create.before` throws. Cells are user/account/outbox rows left (seed row not counted). Session count equals account count in every run.

| variant | ok | dupKey | accountFail |
|---|---|---|---|
| transaction off, `after` hook | 1/1/1 | **1/1/0** | **1/0/1** |
| transaction on, `after` hook | 1/1/1 | **1/1/0** | 0/0/0 |
| transaction off, `before` hook | 1/1/1 | 0/0/0 | 1/0/1 |
| transaction on, `before` hook | 1/1/1 | 0/0/0 | 0/0/0 |
| transaction on, `before`, outer `prisma` client | 1/1/1 | 0/0/0 | 0/0/0 (the outer write was rolled back too, see below) |
| transaction off, trigger | 1/1/1 | 0/0/0 | 1/0/1 |
| transaction on, trigger | 1/1/1 | 0/0/0 | 0/0/0 |

- "transaction off, `before`" is safe only when the **outbox** insert fails. It writes the outbox row before the user row, as two commits. A crash or a failed user insert between them leaves an orphan event (**inferred** from the order; not run).
- A failed outbox write surfaces to the caller as `Failed to create user` (before hook and trigger).
- A sample row is in `logs/q1-rows.log`.

## Q1: open transaction is not isolated (observed)

- `node q1-isolation.ts`: interactive `$transaction` writes, then an outside `prisma.outboxEvent.create` resolves OK in 0 ms, then the transaction throws. Rows after: `[]`. The "successful" outside write is gone.
- `node q1-isolation3.ts`, 500 outside writes: failing **nested write** (implicit transaction) left 461 of 500 that had reported OK. Failing batch `$transaction([...])` left 500 of 500 (no loss seen; this does not prove it is safe).
- Source: the adapter's mutex is taken only in `startTransaction` (`@prisma/adapter-better-sqlite3/dist/index.mjs:597-610`). `queryRaw` (`:487`) and `executeRaw` (`:504`) do not take it, and there is one connection.
- A second `PrismaClient` on the same file (`q1-isolation2.ts`): its write timed out after 5201 ms while the first transaction was open. **Inferred:** better-sqlite3 is synchronous, so that wait also blocks the event loop.
- Lock wrapper around the adapter (`q1-lockfix.ts`): 500 of 500 survived for both the interactive and the nested case. But using the outer client inside an interactive transaction then **hangs forever** (the tx `timeout: 1000` did not fire). Not tested together with Better Auth.
- **What it means for the recommended setup (inferred from `q1-isolation.ts`, not run with Better Auth):** with `transaction: false`, sign-up writes are "outside" writes. If another request's interactive `$transaction` or nested write on the same client rolls back, a sign-up that reported OK could be lost. The trigger's user and outbox rows are one statement, so they are kept or lost together and K3 atomicity holds. The same applies to any other write in the app.
- Not checked: whether this is a known or fixed upstream issue.

## Q1: concurrent sign-ups (`node q1-load.ts <variant> <n> [failEveryNth]`, `logs/q1-load.log`)

| variant | 10 | 50 | 200 |
|---|---|---|---|
| transaction off, `before` | 10 ok | 50 ok, 682 ms | 200 ok, 2376 ms |
| transaction on, `before`, default options | 10 ok | 46 ok, 4 fail | **45 ok, 155 fail** |
| transaction on, `transactionOptions: {maxWait: 30000, timeout: 30000}` (`TX_OPTS=1`) | | | 200 ok, 8997 ms |
| transaction off, trigger | | 50 ok, 730 ms | 200 ok, 2775 ms |

Failures were `Unable to start a transaction in the given time`. Sign-up hashes the password inside the transaction, so sign-ups run one at a time (**inferred** from `sign-up.mjs` and the timings). One run per cell, on this Mac only.

## Q1d. Trigger (observed)

Migration: `npx prisma migrate dev --name outbox_user_trigger --create-only`, hand-write SQL, `npx prisma migrate deploy`.

```sql
CREATE TRIGGER "user_created_outbox" AFTER INSERT ON "user"
BEGIN
  INSERT INTO "OutboxEvent" ("id","eventId","eventType","eventKey","ownerId","payload","status","attempts","lockedUntil","createdAt")
  VALUES (
    lower(hex(randomblob(16))),
    lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
    'user.created',
    'user.created:'||NEW."id",
    NEW."id",
    json_object('id',NEW."id",'email',NEW."email"),
    'pending', 0,
    strftime('%Y-%m-%dT%H:%M:%f+00:00','now'),
    strftime('%Y-%m-%dT%H:%M:%f+00:00','now')
  );
END;
```

- Dates: trigger rows and Prisma rows are both TEXT `2026-12-22T06:26:47.931+00:00`. The SPEC 7.4 claim query via `$queryRaw` claimed both (`logs/q1-format.log`).
- **Rebuilding `user` silently drops the trigger** (`logs/q1-rebuild.log`): changing `User.name` to `String?` produced `-- RedefineTables ... DROP TABLE "user"`. Triggers before 1, after 0. No warning. Users and outbox rows unchanged (1, 2).
- **Rebuilding `OutboxEvent` fails halfway** (`logs/q1-rebuild2.log`, `ownerId` to `String?`): `P3018 ... error in trigger user_created_outbox: no such table: main.OutboxEvent`. Left behind: no `OutboxEvent` table, a `new_OutboxEvent` table, the trigger still there, and a failed migration that blocks later ones.
- **Rule that worked for both rebuilds** (`sh rebuild.sh <name> <Model> <field> recipe`): put `DROP TRIGGER IF EXISTS "user_created_outbox";` at the top of the generated migration and the full `CREATE TRIGGER` at the end. Both applied; triggers 1, old outbox row kept, and one more user insert added an outbox row. Generate with `--create-only` so it can be edited before it is applied.
- With `transaction: false`, a failed account insert leaves a user with no account, plus its event. SPEC K3 (user + outbox together) still holds.

### Social (OIDC) sign-up, source only, not run

`oauth2/link-account.mjs:316` wraps `internalAdapter.createUser` + `createAccount` in `runWithTransaction`. `createUser` goes through `createWithHooks(..., "user")`, the same adapter insert. So the trigger fires, and a `before` hook runs. `db/internal-adapter.mjs:168` has `createOAuthUser`, also wrapped.

Magic link, phone number, email OTP and anonymous plugins call `createUser` without their own `runWithTransaction` (from a grep of call sites; wrappers higher up were not traced). A `before` hook may not be atomic there. The trigger is.

## Q1e. Exact code

Recommended: the trigger SQL above, with `prismaAdapter(prisma, { provider: "sqlite" })`.

Hook alternative that is atomic (`app/q1.ts`, variant `tx-before`). It needs `transaction: true`, `before` (not `after`), and raised `transactionOptions`:

```ts
const outboxPlugin = { id: "outbox", schema: { outboxEvent: { fields: {
  eventId: { type: "string" }, eventType: { type: "string" }, eventKey: { type: "string" },
  ownerId: { type: "string" }, payload: { type: "string" } } } } };

betterAuth({
  database: prismaAdapter(prisma, { provider: "sqlite", transaction: true }),
  plugins: [outboxPlugin],
  databaseHooks: { user: { create: { before: async (user, ctx) => {
    const id = user.id ?? crypto.randomUUID();
    await (await getCurrentAdapter(ctx.context.adapter)).create({ model: "outboxEvent", data: {
      eventId: crypto.randomUUID(), eventType: "user.created", eventKey: `user.created:${id}`,
      ownerId: id, payload: JSON.stringify({ id, email: user.email }) } });
    return { data: { id } };
  } } } },
});
```

## Q2. Multi-file schema (`app/q2/`, `app/q2fk/`, `logs/q2*.log`)

Config: `schema: "prisma/schema"`, `migrations: { path: "prisma/migrations" }`. Files: `schema.prisma`, `auth.prisma`, `outbox.prisma`, `examples/task.prisma`. Generator `output = "../../generated"` (relative to the schema file).

- **2a (observed):** the nested `examples/` folder is picked up. The init migration has `CREATE TABLE "Task"` and the client has `models/Task.ts`.
- **2b (observed):** relation with no back-relation fails `prisma validate`:
  `Error code: P1012 ... Error validating field `owner` in model `Task`: The relation field `owner` on model `Task` is missing an opposite relation field on the model `User`. Either run `prisma format` or add it manually.`
- **2c (observed):** scalar `ownerId` + `@@index([ownerId])`. After moving `examples/` away, `validate` and `generate` pass and `Task.ts` is gone from `generated/models`. `migrate dev --name remove-examples --create-only` wrote:

```sql
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Task";
PRAGMA foreign_keys=on;
```

  `migrate deploy` on a database with 1 row each: before `{user:1, Task:1, OutboxEvent:1}`, after `{user:1, OutboxEvent:1}`. `migrate status`: up to date.
- **2c without a TTY (observed, `logs/q2-nontty.log`):** with a row in `Task`, both `migrate dev --name remove-examples` and the same with `--create-only` fail: `Prisma Migrate has detected that the environment is non-interactive`. No migration is written. The successful `--create-only` run above had an **empty** `Task`. In a terminal it should ask to confirm (**inferred**).
- **Non-interactive path that worked, with 1 row in `Task`:**

```sh
mkdir prisma/migrations/<timestamp>_remove_examples
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema --script > prisma/migrations/<timestamp>_remove_examples/migration.sql
npx prisma migrate deploy
```

  The file held only SQL (the config banner did not go to stdout). After deploy: `{user:1, OutboxEvent:1}`, status up to date. It drops data with no prompt. It diffs against the live database, so that database must match the migrations first (**inferred**).
- **2d (observed):** a hand-added `FOREIGN KEY ... ON DELETE CASCADE` applies, and `migrate status` says up to date. But `migrate diff` (database to schema) wants to rebuild `Task` without it, and the next `migrate dev --create-only` with **no schema change** wrote that rebuild migration. The FK would be lost. An earlier plain `migrate dev` in this state, with stdin open and no `--name`, hung and was stopped (**inferred:** waiting at the name prompt).
- Consequence of no FK (**inferred**): deleting a user does not delete that user's tasks. The app must do it.

## Q2 commands

Run in `app/q2/` (2d in `app/q2fk/`) with `DATABASE_URL=file:$APP/data/<name>.db`:

```sh
npx prisma validate                                   # 2b, 2c
npx prisma migrate dev --name init                    # q2fk: add --create-only, then hand-edit the SQL
npx prisma generate
mv prisma/schema/examples ../q2-removed-examples
npx prisma validate && npx prisma generate
npx prisma migrate dev --name remove-examples --create-only
npx prisma migrate deploy && npx prisma migrate status
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema --script   # 2d, q2fk
npx prisma migrate dev --name after-fk --create-only </dev/null                       # 2d, q2fk
```

## Not tested

Two API processes on one file, a real OIDC provider, crash (kill) cases, and Better Auth running on top of the lock wrapper.

`app/invalid-run/` holds a first rebuild attempt with wrong shell arguments. Ignore it.
