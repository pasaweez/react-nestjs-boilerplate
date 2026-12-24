# core-p4: Better Auth on the full guard, and an MCP client with DCR off

Throwaway prototype, run 2026-12-22. Code in `app/`, raw output in `app/logs/`. Paths below are relative to `spikes/core-p4/`.

Versions: Node 24.20.0, pnpm 11.25.0, better-auth 1.7.31, @better-auth/prisma-adapter 1.7.31, @better-auth/mcp 1.7.31, @better-auth/oauth-provider 1.7.31, prisma / @prisma/client / @prisma/adapter-better-sqlite3 7.10.1. The only better-sqlite3 installed is 12.11.1.

`core-p1/app` and `core-p2/app` had no `node_modules`, so this is a fresh install.

## Data favors

- **Q1:** keep the design (Better Auth on the guarded `db.client`, `transaction: false`, trigger). One change to the `db.ts` sketch: `client.$transaction` must read as `undefined`, not be a function that throws.
- **Q2:** the seed script calls `auth.api.adminCreateOAuthClient` with an operator session. The running API also needs `clientPrivileges: () => false`, because DCR off alone does not stop a signed-in user from creating a client. Only the seed script's own auth instance allows it.

## Commands

```sh
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd app && corepack pnpm install
export DATABASE_URL=file:$PWD/base.db
npx prisma migrate dev --name init                 # schema: spikes/sec-hardening + OutboxEvent + Plain
# copy the P1 trigger migration to prisma/migrations/29990000000000_trigger/
npx prisma migrate deploy && npx prisma generate
sqlite3 base.db 'PRAGMA journal_mode=WAL; PRAGMA wal_checkpoint(TRUNCATE);'
mkdir -p data logs
node q1.ts <1|2|3>            # guard on
NOLOCK=1 node q1.ts <1|2|3>   # control: guard part 1 (FIFO lock) off
node q1-txprop.ts
node q2.ts; RESTRICT=1 node q2.ts
```

## Q1. Better Auth on the full guard

Guard (`app/db.ts`): P2 FIFO lock, lock-first write, COMMIT guard, and the outer-client check as a client extension. P2's adapter-level check is left out. `db.client` is a Proxy over the extended client. Transactions start on the unextended base.

Load: 200 `auth.api.signUpEmail` started at once. 50 `db.transaction` (write, wait 15 ms, throw) and 200 plain creates are spread over 2.5 s. Rows are read by a separate `sqlite3` process after the run.

### Observed

| | guard run 1 / 2 / 3 | lock off run 1 / 2 / 3 (control) |
|---|---|---|
| sign-ups returned OK | 200 / 200 / 200 | 200 / 200 / 200 |
| OK but no user row | 0 / 0 / 0 | **73 / 67 / 71** |
| OK but no account row | 0 / 0 / 0 | **73 / 67 / 71** |
| OK but no `user.created` OutboxEvent | 0 / 0 / 0 | **73 / 67 / 71** |
| user = account = outbox rows | 200 / 200 / 200 | 127 / 133 / 129 |
| plain writes OK, then missing | 0 / 0 / 0 of 200 | **112 / 106 / 106** of 200 |
| rollback tx rejected with the marker error | 50 / 50 / 50 | 50 / 50 / 50 |
| other tx errors (P2028 and so on) | 0 | 0 |
| rows left from rolled-back tx | 0 | 0 |
| `OUTER_CLIENT_IN_TX` during the load | 0 | 0 |
| hangs (60 s watchdog) | 0 | 0 |
| load time | 2489 to 2491 ms | 2488 to 2491 ms |

- The load does overlap. With the guard, 73 to 77 `user` inserts and 106 to 107 `Plain` inserts arrived while a transaction was open, and waited.
- The load time is set by the 2.5 s schedule. It is not a speed measure.
- `signInEmail` then `getSession` with its cookie: both returned the right user in all 3 guard runs. In the control runs sign-in returned 401, because that user's row was lost.
- Positive control: `signUpEmail` called inside `db.transaction` failed with `OUTER_CLIENT_IN_TX` (1 throw, no user row).
- Properties Better Auth read on the proxy during sign-up and sign-in: `_runtimeDataModel`, `user`, `account`, `session` (`plain` is the test's own).

### `$transaction` on the proxy (`app/logs/q1-txprop.log`)

Source, `@better-auth/prisma-adapter/dist/index.mjs`:

- `:417` (`consumeOne`) and `:467` (`incrementOne`): `inTransaction || typeof db.$transaction !== "function" ? fn(db) : db.$transaction(fn)`. The direct path (no `$transaction`) is taken when `where` has an `id` condition (`consumeOne`, `:387`) or an `id` equality (`incrementOne`).
- `:484`: `prisma.$transaction` for `transaction: true` only.

| `client.$transaction` | 50 parallel `consumeOne` (non-id where) | 50 parallel `incrementOne` (limit 5) |
|---|---|---|
| a function that throws (sketch wording) | 0 winners, 50 errors | 0 winners, 50 errors |
| `undefined` | 1 winner, 0 errors | 5 winners, 0 errors, final count 5 |

- So "`$transaction` throws" breaks these two adapter calls. `undefined` makes the adapter take its non-transaction path, and the guarded write still let only the allowed number win (observed, one process).
- `$transaction` was never read during sign-up, sign-in or the whole Q2 flow (it is absent from `clientPropsRead`). So Better Auth on these paths does not call anything the proxy lacks.
- Which call sites reach the non-`id` path (grep of `better-auth` and `oauth-provider` only, not run): database rate-limit storage (`key`) and OAuth client JWKS refresh (`clientId`). Verification consume, refresh rotation, two-factor and organization calls all include `id` (read).
- With `undefined`, the type `Omit<PrismaClient, '$transaction'>` still matches the runtime.

### Not covered

- One process only. Two API processes were not run.
- Password hash is the default, not argon2id.
- No tx timeout fired under this load.
- No transaction committed in the load (`begins` 51, `rollbacks` 51). The COMMIT guard was installed but not exercised with Better Auth. P2's injected test is still the only evidence for it.
- API keys and passkey are separate packages. They were not installed, so their `consumeOne` / `incrementOne` calls were not checked. Check API key limits when K-steps add them.
- The test used `{ open: true }` in AsyncLocalStorage and sets it to false after the callback (as P2 did). The sketch's `inTx.run(true, ...)` never clears it. Work started in the tx and finished later would then be rejected (inferred, not run).

## Q2. MCP client with DCR off

**Closed.** A pre-registered public client completed code + PKCE to a token with `allowDynamicClientRegistration: false`.

### Source

Paths: `OP` = `@better-auth/oauth-provider/dist/authorize-J-KKLn2h.mjs`, `MCP` = `@better-auth/mcp/dist/index.mjs`.

- `MCP:180-187`: `mcp()` builds `oauthProvider` and adds its `resource` to `resources` and `clientRegistrationDefaultResources`.
- `OP:6208` `/admin/oauth2/create-client`, `OP:6243` `SERVER_ONLY: true`, `OP:6378` it calls `createOAuthClientEndpoint(..., { admin: true })`.
- `OP:5817-5820`: that function still needs a session (`assertClientPrivileges`, then `UNAUTHORIZED` without one). `OP:5834`: the client is owned by the session user.
- `OP:6380` `/oauth2/create-client` is a normal HTTP route with `sessionMiddleware`. It does not read `allowDynamicClientRegistration`.
- `OP:3915-3926`: `clientPrivileges` is checked only when it is set.
- `OP:5362`: `/oauth2/register` returns `FORBIDDEN` when DCR is off.
- `OP:962-968`: `enforcePerClientResources` defaults to true. So the client needs a resource link; the server-side create adds it.
- `better-auth` 1.7.31 has no `oidc-provider` or `mcp` folder in `dist/plugins`, and its `dist` has no `trustedClients` or `registerOAuthApplication` (grep, no match).
- The client table is `oauthClient` (not `oauthApplication`). There is no `trustedClients` option in this provider; `cachedTrustedClients` is a cache list of client ids (read, `resource-challenge-xa9f4kTL.mjs:521-539`).

So no direct DB insert is needed.

### Observed (`app/logs/q2-default.log`, `q2-restrict.log`; real HTTP, guarded client)

| check | no `clientPrivileges` | running API `() => false`, seed instance `() => true` |
|---|---|---|
| `adminCreateOAuthClient` without headers | 401 | 401 |
| the admin path over HTTP | 404 | 404 |
| `adminCreateOAuthClient` with operator cookie | client id, no secret, auth method `none` | same |
| resource link row | `<base>/mcp` | same |
| metadata `registration_endpoint` | absent | absent |
| `POST /oauth2/register`: anonymous, user, operator | 403, 403, 403 `Client registration is disabled` | same |
| `POST /oauth2/create-client` by an ordinary user | **201, client created** | 401 |
| authorize, consent, token (ordinary user) | 200, consent shown, 200 | same |
| token `aud` includes `<base>/mcp`; `POST /mcp` with it | yes; 200 | same |
| refresh, then reuse of the old refresh token | 200, 400 | same |
| code replay; wrong `code_verifier` | 400; 400 `invalid_grant` | same |
| authorize without `code_challenge` | `error=invalid_request` (`pkce is required for public clients`) | same |

`OUTER_CLIENT_IN_TX` count: 0. The OAuth paths also read `jwks` and the `oauth*` delegates on the proxy, with no `$transaction` problem.

### Seed script shape

```ts
// running API
createAuth({ clientPrivileges: () => false });
// seed script only: its own instance on the same database
const seed = createAuth({ clientPrivileges: () => true });
// get an operator session cookie, then
await seed.api.adminCreateOAuthClient({
  headers: new Headers({ cookie }),
  body: { client_name, redirect_uris, token_endpoint_auth_method: 'none', application_type: 'native',
          grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] },
});
```

- Observed: with `() => false` on the running instance, an ordinary user got 401 on `create-client`, and authorize, consent, token and refresh still worked for the seeded client.
- Do not use an email check such as `user.email === operatorEmail`. Emails are not verified in this config, so whoever signs up with that address first would get the right (inferred).
- The create body has no `client_id` field (read, `OP:6208`). The id is generated, so the seed must print or store it.
- A second seed run would create a second client. The seed needs a lookup first (inferred, not run).
- The seed needs a real operator session. If that operator has 2FA on, a plain `signInEmail` will not return one (inferred, not run).
- The client row has the operator's `userId` with `onDelete: Cascade`, so deleting that user deletes the client (inferred from source and schema, not run).
- Not tested: a real MCP client program, the update/delete/rotate client routes under `clientPrivileges`, a custom `skip_consent`.
