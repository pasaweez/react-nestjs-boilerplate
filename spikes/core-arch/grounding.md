# Grounding for the core architecture (K1-K7)

Repo-relative paths. The repo is greenfield for code: no `apps/` yet, only `packages/` stubs, root config (pnpm 11, turbo, oxlint, prettier, vitest 5, TS 5.9), and docs.

## Task

Design the module map, types and signatures for the **core** of the boilerplate: K1-K7 in `docs/spec/SPEC.md` section 4 and their Gherkin tests in section 8 (lines ~352-560). Examples E1-E7 are NOT built now, but the core must give them a seam (SPEC 3.1, 3.2), and the design must show where E1 (tasks) and E5 (task.completed producer) plug in.

## Read first (authority order: prototypes > SPEC > ADRs > DESIGN)

1. `docs/spec/SPEC.md` sections 3, 4 (K1-K7), 7 (entities, 7.4 event path), 8 (K1-K7 tests, E5 tests), 12.
2. `docs/design/DESIGN.md` sections 3, 4, 6, 7 (folder tree, where code goes), 9 (repository pattern), 10 (API boundary). DESIGN is older; where it says ADR-0041/0042 are "proposed" or a thing is "not tested", SPEC and the prototypes below override it. ADR-0041 and 0042 are accepted.
3. `docs/adr/` 0013, 0014, 0015, 0018, 0027, 0029, 0030, 0031, 0035, 0039, 0040, 0041, 0042.
4. `AGENTS.md` (rules: only `*.prisma-repository.ts` imports Prisma; only `src/config.ts` reads env; default-deny; core never imports `examples/` except `src/examples.ts`).
5. `docs/research/two-services.md` section 2 (one Prisma major per package works; default-deny guard 0/43 leaks; mcp verifies api JWT via JWKS from another process; API key verify via `/internal/api-keys/verify`, needs the api-key plugin per-key rate limit raised; internal token guard works).
6. `docs/research/sec-hardening.md` sections 2 (SSRF code, 16/16, DNS rebinding pinning), 3 (throttler Redis storage), 4 (Better Auth settings incl. TOTP replay hook).

## Locked decisions (do not re-open)

NestJS 12 + Fastify; api = Prisma 7 on SQLite (better-sqlite3 adapter); events = Prisma 6 on MongoDB replica set, plus a worker entry; mcp = official MCP TS SDK, separate server; Better Auth (email+password argon2id, 2FA TOTP, passkeys, generic OIDC, `mcp()` provider, api-key plugin) with our own global `SessionGuard` + `@Public()`; internal token guard for `/internal/*` and all of events; BullMQ (+ job schedulers) on ioredis; Socket.IO sharded Redis adapter; zod in `packages/schemas` (no Nest imports) through the NestJS 12 Standard Schema pipe; @nestjs/swagger code-first OpenAPI 3.1 + Scalar + committed `openapi.json` with drift check; orval + TanStack Query in web; TanStack Router file routes; Standard Webhooks; SSRF controls per ADR-0035; repository interface + Symbol token + one `*.prisma-repository.ts` per module (ADR-0027); `@repo/*` scope; MIT. Event path option B (SPEC 7.4): outbox in api SQLite, relay -> BullMQ `fan-out-event` (jobId = eventId) -> events writes one Delivery per endpoint, unique (eventKey, endpointId) -> delivery relay signs and posts with the Standard Webhooks retry schedule.

## Prototype facts (observed 2026-12-22; reports in spikes/core-p1, core-p2, core-p3 RESULTS.md)

P1, user.created atomicity:
- Better Auth `databaseHooks.user.create.after` is never atomic (queued until after the transaction). `before` + `prismaAdapter(..., { transaction: true })` is atomic, but failed 155 of 200 concurrent sign-ups at default tx options (password hashing runs inside the tx); 200/200 with raised `transactionOptions` but 9.0 s vs 2.8 s.
- A SQLite `AFTER INSERT` trigger on `user` (in migration SQL) that inserts the `OutboxEvent` row commits/rolls back with the user insert. 200/200 concurrent sign-ups in 2.8 s. Covers every Better Auth create path (OIDC `link-account` and `createOAuthUser` go through the same `createWithHooks` insert; source-read).
- Trigger hazard: a Prisma migration that rebuilds `user` silently drops the trigger; rebuilding `OutboxEvent` fails half-applied (P3018). Rule that worked: `DROP TRIGGER IF EXISTS` at the top of such a migration and `CREATE TRIGGER` at the end, plus a test that the trigger exists.
- Better Auth `getCurrentAdapter` exposes only the Better Auth adapter, not a Prisma tx.

P1, Prisma multi-file schema:
- Prisma 7 `prisma/schema/` folder picks up nested `prisma/schema/examples/*.prisma`.
- A relation Task -> User requires a back-relation field on core `User` (P1012). So example models use a plain scalar `ownerId` + index, no relation. Prisma removes a hand-added FK at the next migration, so no FK at all; deleting a user must delete example rows in app code (or the example subscribes to a user-deleted hook).
- After deleting `prisma/schema/examples/`, `prisma migrate dev` refuses in a non-TTY when the table has rows. `prisma migrate diff --from-migrations ... --to-schema ... --script` into a new migration folder, then `migrate deploy`, worked.

P2, SQLite through Prisma 7 (critical):
- `@prisma/adapter-better-sqlite3` 7.10.1 (npm latest) loses acknowledged writes: a write on the client while another caller's interactive `$transaction`, nested write, or batch `$transaction([...])` is open joins that transaction and is undone by its rollback (re-run: interactive 0 of 1 survived; nested write 461 of 500). Upstream: prisma issue #30623 (open), fix PR #30701 merged to the v7 branch 2026-11-30, not released.
- Fix that lost 0 writes: wrap the adapter so every query and transaction goes through one FIFO lock. Also needed: write-lock as the first statement of each transaction (read-then-write transactions failed 80-138 of 500 across 2 processes without it); `ROLLBACK` when `COMMIT` fails (issue #29933, later OK writes vanish otherwise); a Prisma client extension using AsyncLocalStorage that throws "outer client used inside a transaction" (otherwise P2028 timeout, and the blocked write still commits).
- On 7.11 the lock part can be dropped; keep the others (inferred for 7.11).
- Outbox claim SQL (SPEC 7.4) through `$queryRaw` works: 200/200 claimed exactly once across 2 processes, 5 runs. `lockedUntil` must be NOT NULL with a default; Prisma's ISO text format compares correctly; a lease written with SQL `datetime()` uses another format and is claimed at once (so compute times in JS and bind them).
- BullMQ `add` with the same jobId is a no-op while the job exists; if it was already completed and removed, a re-add runs again. So the events unique key (eventKey, endpointId) is the real guard.

P3, API docs and inbound raw body:
- @nestjs/swagger 12.1.3 supports top-level `webhooks` via `createDocument(app, { ...builder.build(), webhooks })`; schemas from a zod registry with `z.toJSONSchema(s, { io: 'output', target: 'draft-2020-12' })`. Spectral `spectral:oas` clean; ajv validates real payloads; Scalar renders them. `@ApiWebhook` also registers a live route, so do not use it.
- Inbound raw body: `NestFactory.create(..., { rawBody: true })` with the default body parser; Better Auth and JSON routes still work; Standard Webhooks verify over `req.rawBody` (one changed byte 401, re-serialized JSON 401). `bodyParser: false` silently disables rawBody. JSON parses before the signature check, so signed malformed JSON gets 400. Per-route body limit needs an `onRoute` hook.

## Owner constraints for this run

- Max 5 live check lanes per PR. No remote yet: "PR" = a local commit unit. CI (ADR-0037) cannot run; run its steps locally.
- K7 with core only has nothing to remove. The seam and script must be proven with a throwaway fixture example now, then the full K7 scenario reruns when E1 lands.
- Repo will be public: no home paths, no personal names in committed text.
- Keep it small (YAGNI); no abstraction with one implementation unless an ADR requires it (ADR-0027 requires the repository interface).
