# Architecture

How the services fit together, where new code goes, and what the design does not cover. What each feature must do is in [SPEC.md](SPEC.md). The reason for each choice is in the [decision records](adr/README.md).

## Services

| Service | Stack | Owns |
|---|---|---|
| `gateway` | nginx, only in compose | Nothing. It sends the public paths to `web`, `api` and `mcp`. |
| `web` | React, Vite, TanStack Router and Query, Lingui, served by nginx | Nothing. It calls `api` only. |
| `api` | NestJS on Fastify, Prisma 7, SQLite | Users, sessions, API keys, OAuth clients, the event outbox, timed jobs, Socket.IO |
| `events` | NestJS on Fastify, Prisma 6, MongoDB | Webhook endpoints, deliveries and their attempt log. Internal HTTP only. |
| `worker` | Second entry point of `events` (`src/worker.ts`) | Nothing of its own. It fans events out and sends webhooks. |
| `mcp` | Official MCP TypeScript SDK | Nothing. It checks the caller, then calls `api`. |

- No service opens the database of another service.
- `gateway` is the way in to the stack. It answers 404 to a path that is not public, and writes no access log (ADR-0046).
- The browser sends every request for data to `api`. `api` forwards webhook endpoint calls to `events`.
- Redis holds only BullMQ queues. It is trusted: keep it on a private network.
- MongoDB must run as a replica set, also with one node.
- `api` uses Prisma 7, and `events` Prisma 6, because Prisma 7 has no MongoDB support. Keep one major version in each package (ADR-0008, ADR-0029).

## Main flows

**An event becomes a webhook** (ADR-0042). Delivery is at least once.

1. The repository writes the data and one `OutboxEvent` row in one SQLite transaction.
2. `relay-outbox-events` in `api` claims a row, adds a `fan-out-event` job to Redis, then marks the row.
3. `worker` writes one `Delivery` for each endpoint of that user that subscribes to the event.
4. `relay-deliveries` in `worker` claims a delivery, signs it, sends it and writes the attempt. A failure is tried again later.

- A crash between two steps repeats the step. The unique key (`eventKey`, `endpointId`) stops a second delivery. The BullMQ job id helps only while the job still exists.
- A send that takes longer than its lease is sent again. The receiver must ignore a `webhook-id` it has seen.
- A repeated fan-out can add a delivery for an endpoint that was created between the two runs.
- Core raises no event through the outbox. Without the examples the outbox has no producer. This is on purpose: it is there for your first event.
- `webhook.test` does not use the outbox. `events` writes that delivery itself.

**Live update.** After the commit, the service calls `LiveGateway.send`. It checks the session of each open socket again, then sends a small signal. The page loads the data over HTTP.

**MCP call.** `mcp` checks an OAuth access token against the keys of `api`, or an API key through `POST /internal/api-keys/verify`. Then it calls `/internal/*` on `api` with the user id.

**API types.** zod schemas in `packages/schemas` check requests in `api` and make `apps/api/openapi.json`. orval makes the web hooks from that file. CI fails when the file is old.

## Folder tree

```
apps/
  <app>/Dockerfile              the image of the app; worker uses the one of events
  web/
    src/routes/                 one file per page; _authed/ needs a session
    src/features/<feature>/     components and hooks of one feature
    src/api/gen/                orval output; generated, not in git
    src/api/mutator.ts          the fetch behind every hook; throws on a failed call
    src/i18n.ts                 loads the message catalog before the first render
    src/locales/                one message catalog for each language (.po)
    e2e/                        browser tests
  api/
    prisma/schema/, migrations/
    openapi.json, asyncapi.yaml generated, in git
    src/app.ts                  registers every core controller and provider
    src/main.ts                 starts the server and the timed jobs
    src/config.ts               the only core reader of process.env
    src/auth/                   Better Auth, the session guard, @Public()
    src/db/                     the SQLite client and its guard
    src/live/                   Socket.IO events to one user
    src/jobs/                   the runner of timed jobs
    src/outbox/                 the event outbox and its relay
    src/<feature>/              controller, service, repository, tests
  events/
    prisma/schema.prisma        no migrations: db push
    src/main.ts, src/worker.ts  the two entry points
    src/endpoints/, src/deliveries/
    src/jobs/<job>/             the jobs of worker
  mcp/
    src/tools.ts                the core tool
  docs/                         the docs site; it shows the files in docs/
packages/
  schemas/                      zod schemas and types for all apps; no Nest imports
  nest-common/                  internal token guard, request log, webhook sender
gateway/                        nginx config of the gateway
scripts/test/cross/             tests over several services, with Docker
```

Each app and `packages/schemas` also has `src/examples.ts` and an `examples/` folder, except `events`.

### Where new code goes

1. **REST endpoint**: add the route to `<feature>.controller.ts` and the logic to `<feature>.service.ts` in `apps/<app>/src/<feature>/`. Put the request and response zod schemas in `packages/schemas/src/` and export a new file from `index.ts` (an example: from `examples.ts`). In api, run `pnpm spec:generate` at the root (it builds first) and commit `openapi.json`. A list: see **Paged lists** below.
2. **Feature**: create `apps/<app>/src/<feature>/` with controller, service, repository and tests. Core api features have no module file: list the controller and providers in `src/app.ts`. An example, and a feature in events, has a `<feature>.module.ts`.
3. **Table or collection**: in both apps, add `<feature>.repository.ts` (interface and token) and `<feature>.prisma-repository.ts` (Prisma code).
   - api: add the model to `prisma/schema/core.prisma`. When a row belongs to one user, add a relation to `User` with `onDelete: Cascade`, as `auth.prisma` does, and the list on `User` in `auth.prisma`. `OutboxEvent` has none: it is a delivery record. An example puts its model in `prisma/schema/examples/` and keeps only `ownerId`, because core must not name an example. Then run `pnpm --filter @repo/api exec prisma migrate dev --name <name>` and `pnpm --filter @repo/api generate`.
   - events: add it to `prisma/schema.prisma`. There are no migrations. Run `pnpm --filter @repo/events db:push`, then `pnpm --filter @repo/events generate`.
4. **Timed job in api**: a `JobDef` (name, interval, `run`) in the feature folder, added to the job list: `src/main.ts` for core, `src/examples.ts` for an example. A core job that needs a setting is a function that takes the value and returns the `JobDef`; `main.ts` calls it with the config.
5. **Queue job in events**: the payload schema in `packages/schemas/src/jobs.ts`, the processor in `apps/events/src/jobs/<job>/`, registered in `start-worker.ts`. A job that reads api data runs in api (ADR-0041). A BullMQ job id must not contain `:`.
6. **Webhook event**: a `defineEvent` entry with `raisedBy: 'app'` in `packages/schemas/src/events/core.ts` (an example: its own file, listed in `examples.ts`). The endpoint page, the fan-out and `openapi.json` read the catalog, so they need no change. Add the name to the list in `catalog.test.ts`. In the prisma repository, call `appendEvents(tx, ...)` in the transaction that changes the data (example: `tasks.prisma-repository.ts`). Then run `pnpm spec:generate`.
7. **Socket event**: an entry in `coreSocketEvents` in `packages/schemas/src/socket-events.ts` (an example: `exampleSocketEvents` in `examples.ts`). Send it from the service with `LiveGateway.send`, after the commit. Then run `pnpm spec:generate` and commit `asyncapi.yaml`.
8. **External API**: a service in the feature folder with its own `HttpClient`: set `timeout` and `retry.attempts` (example: `examples/holidays/holidays.service.ts`).
9. **MCP tool**: a `ToolDef` in `apps/mcp/src/tools.ts` (core) or `apps/mcp/src/examples/<example>/`, with a zod input schema (in `packages/schemas` when api uses it too). It calls api `/internal/*` only, with all input in the body, never in the path.
10. **Internal route in api**: under `/internal/`, with `@Public()`, the internal token guard and `@ApiExcludeController()`. `@Public()` turns off the session check, so the route is open without the guard.
11. **Page**: `apps/web/src/routes/_authed/<path>.tsx` for a signed-in page with the normal layout, else `routes/<path>.tsx`. `pnpm build` updates `routeTree.gen.ts`; commit it. The link goes in `src/features/layout/layout.tsx` (an example: in `src/examples.ts`). Feature parts go in `src/features/<feature>/`. Data comes through the orval hooks in `src/api/gen/`. A failed call throws an `Error`; an `ApiError` has the status and the body (`src/api/mutator.ts`). A call with no full answer after 15 s, or 120 s for a `FormData` body (an upload), fails too, and a write may still be saved. Every text the user reads goes through Lingui (see **Messages** below).
12. **Environment variable**: `.env.example`, that service in `compose.yaml` (without it the container never gets the value), and that app's `src/config.ts`. An example reads its own in `src/examples/<example>/*.config.ts`. A variable for the web page is read at build time: it goes in `build.args` in `compose.yaml` and in an `ARG` in `apps/web/Dockerfile`. A public URL is an origin (`originSchema`): paths come from `BASE_PATH`.
13. **Tests**: unit tests beside the file as `<name>.test.ts`; tests over several services in `scripts/test/cross/`; browser tests in `apps/web/e2e/`.
14. **Shared code**: in a package only when a second app needs it. An app that uses a new package also needs it in its `Dockerfile`: one `COPY` of its `package.json` and one of its folder. A new file or folder that an app reads at run time also needs a `COPY` in the last stage of its `Dockerfile`.
15. **Example code**: only under an `examples/` folder, registered only in `src/examples.ts`. Core code never imports from `examples/` (ADR-0040). Oxlint checks this.

## Patterns

**Repository.** A service gets an interface through `@Inject(TOKEN)`, and one `*.prisma-repository.ts` implements it. The interface never shows a Prisma type. There is no base class: each interface has one implementation. No tool checks that only these files import Prisma, so check it in review (ADR-0027). The two exceptions are in `AGENTS.md`.

**Paged lists** (ADR-0047). The example is `examples/tasks/`.

- Spread `pageQuery` into the strict query schema of the list, and use `pageSchema(item)` as the response.
- The repository orders by `createdAt`, then `id`, both descending, and takes `limit + 1` rows to know if there is a next page. Do not use Prisma's `cursor`: it needs the row to exist.
- The service turns `cursor` into a position with `decodeCursor`. It answers the first `limit` rows, and when there is one more, `nextCursor` is `encodeCursor` of the last row it answers.
- Filter on the owner in every query. A cursor is not signed. Add an index on `(ownerId, createdAt)`.
- The web app keeps the cursor in the URL with `validateSearch` on the route.

**Writes to SQLite.** The Prisma adapter for better-sqlite3 has a bug ([prisma/orm#30623](https://github.com/prisma/orm/issues/30623)): a write can join the open transaction of another request and is lost when that one rolls back. `src/db/db.ts` guards against it with a lock.

- Use `db.transaction(async (tx) => ...)`, and only `tx` inside it. `db.client.$transaction` is `undefined` on purpose.
- Remove only the lock, and only when the fix is released and `db.test.ts` passes without it.
- `@prisma/adapter-libsql` does not have the bug, but inserts were 1.4 to 1.8 times slower and it still needs a write lock.

**Queues.** The code uses BullMQ directly, not `@nestjs/bullmq`. With Redis down, that module never finished its start, so the app could not serve requests. Also, two processors on one queue shared the jobs at random. Now `api` starts and answers without Redis.

**Raw body.** `api` starts with `rawBody: true`. Never set `bodyParser: false`: it turns the raw body off with no error, and Better Auth needs it.

**Request log.** `api` and `events` write one JSON line to stdout for each request, when it ends or when the client leaves early (`aborted`). The code is `logRequests` in `packages/nest-common`.

- A line has the time, request id, method, path, status and duration. It never has the query string, headers, cookies, body or client IP address.
- The path can hold an id, such as the user id in `/owners/<id>` on `events`. Never put a secret in a path.
- `api` makes the id, returns it as `x-request-id` and sends it to `events`. It ignores an id from the caller. `mcp` logs the id that `api` returns for each `/internal/*` call.
- `/health` leaves a line only when it fails. Socket.IO traffic does not go through Fastify, so it has no line.
- Error lines are still plain text, without the id.

**Messages** (ADR-0044). The web app has two languages, English (the source) and Thai. `src/i18n.ts` picks and loads one.

- In JSX use `<Trans>`. For a string in a component use `t` from `useLingui()`.
- A sentence with user, server or URL data uses `t`, also in JSX: `<Trans>` reads markup in a value as its own tags.
- A constant of a module uses `msg`, and the component translates it when it renders.
- Write one whole sentence for each message, with named values. Do not join pieces.
- After a new or changed text run `pnpm --filter @repo/web run i18n:extract`, fill the empty `msgstr` in `th.po`, and commit both catalogs. `pnpm check` fails when you forget.
- A date gets the language of the app: `src/lib/date.ts` with `i18n.locale` from `useLingui()`.

## API surfaces

`B` is `BASE_PATH`, empty by default (ADR-0045). The global prefix of `api` is `B/api`, so a controller names its route from `v1` on. The web pages are under `B/app`.

| Surface | Path | Who can call it |
|---|---|---|
| Public | `B/api/v1/public/*` | Anyone. Marked `@Public()`, read only. Give each route a rate limit, as the holidays example does. |
| Private | `B/api/v1/*` | A browser with a session cookie. The service checks the owner. |
| Auth | `B/api/auth/*`, `/.well-known/oauth-authorization-serverB/api/auth` | Better Auth, with its own origin check and rate limit |
| Live | `B/socket.io/` | WebSocket only, with a session and the `Origin` of the web app |
| Internal | `/internal/*` on `api`, all of `events` | Other services with `INTERNAL_TOKEN`. Not in `openapi.json`. |
| MCP | `B/mcp` on `mcp` | An OAuth access token or an API key. Cookies are never read. `/.well-known/oauth-protected-resourceB/mcp` tells a client where to sign in. |

One global guard asks for a session on every route that is not `@Public()`.

## Security

What the code does:

- Passwords use argon2id. Each hash takes about 19 MiB of memory, so many sign-ins at once cost memory.
- A TOTP code works once. The hook in `totp-replay.ts` uses internals of Better Auth, so run `totp.test.ts` after each Better Auth update.
- A passkey sign-in skips TOTP, so the passkey must verify the user (PIN or biometrics).
- OAuth clients cannot register themselves, and a signed-in user cannot create one. Only the seed script can. Keep `clientPrivileges` closed.
- A webhook URL must be https. Private, loopback and metadata addresses are refused when the endpoint is saved and again at each send, and the send uses the address that was checked. Redirects are not followed (ADR-0035).
- **Revoke** for a connected app is our own route. It deletes the consent and the refresh tokens. The library call that deletes a consent leaves the refresh tokens working, so do not replace it.

What you must know before you go live:

- **OIDC sign-in skips TOTP.** The app does not check `acr` or `amr`. Two-factor for those users is the job of the identity provider.
- **CSRF on `B/api/v1` rests on `SameSite=Lax`** and on CORS for one origin. Neither stops another product on the same origin (see [Deployment](DEPLOYMENT.md#several-products-on-one-domain)). Better Auth checks the origin of its own routes; our routes do not, and no test sends a write from another site. If you set `SameSite=None`, add an origin check.
- **No account lockout.** The sign-in limit is per IP address and path.
- **Tokens after sign-out.** An access token works until it expires (`MCP_ACCESS_TOKEN_TTL`, 900 s). A refresh token lives 30 days, each use starts a new 30 days, and it survives sign-out. Revoke is the control. After Revoke, a code that was issued but not used yet still works for up to 600 s.
- **Attachments (example) are checked by their first bytes only.** A file that starts as a PDF can hold anything after that. There is no virus scan. A download is always an attachment with `nosniff`.
- **Webhook secrets are plain text in MongoDB**, because the worker signs with them. There is no route to change a secret. The sender can sign with several.
- **An endpoint is turned off only by a 410 answer**, not after many failures.

## Limits

Run **one `api` process**. Five things depend on it:

- Writes from two processes to one SQLite file are not tested, except the outbox claim.
- `LiveGateway` reaches only the sockets of its own process (ADR-0010).
- The holiday cache is in memory (ADR-0017).
- The counts of the public rate limit are in memory (ADR-0036).
- The counts of the sign-in rate limit are in memory, the default of Better Auth.

More limits:

- Timed jobs run in the `api` process, so a slow job slows requests.
- Users cannot be deleted yet. When you add it, also delete what has no relation to `User`: their API keys (a key would keep working), their endpoints and deliveries in MongoDB, and their example tasks, attachments and attachment files.
- The limit of 20 attachments counts finished uploads. One user can keep many open at once, and they use disk until they end.
- A job that fails its last attempt logs `failed for good`. Set an alert on that text.
- There is no load test, and no test that kills `api` between "add the job" and "mark the row".
- Limits and intervals, such as 500 tasks or a scan every 60 s, are design choices, not measured. Change them when you need to.
