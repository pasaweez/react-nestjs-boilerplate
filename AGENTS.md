# react-nestjs-boilerplate

Domain-agnostic NestJS + React boilerplate. Read `docs/ARCHITECTURE.md` before you add or move code: it has the flows, the folder tree, where new code goes, and the security limits. What each feature does: `docs/SPEC.md`. Words we use: `docs/CONTEXT.md`. Why: `docs/adr/`. Where a new document goes: `docs/README.md`.

## How to work

1. Put the code where "Where new code goes" says, and write the tests with it. For the shape of a feature, look at `apps/api/src/examples/tasks/`: its `README.md` lists the files. A core feature has no module file, and its table has a relation to `User`.
2. Run the tests of one app while you work, for example `pnpm --filter @repo/api test src/<feature>`.
3. Run `pnpm check` before you say you are done. It must exit with 0. It runs typecheck, unit tests, API document check, message catalog check, lint and format check.
4. A page or auth changed: also run `pnpm test:e2e`. Events, webhooks, mcp or internal routes changed: also run `pnpm test:repo`.
5. Update `docs/` when a rule or a flow changes. In your report, name the checks you ran and the ones you skipped.

## Commands

- Node 26 (`.nvmrc`), pnpm 11 (`packageManager`).
- Install: `pnpm install`
- All fast checks: `pnpm check`. One at a time: `pnpm typecheck`, `pnpm test`, `pnpm spec:check`, `pnpm --filter @repo/web run i18n:check`, `pnpm lint`, `pnpm format:check`. Fix the format: `pnpm format`
- Build: `pnpm build`
- Docs site: `pnpm docs:dev`. With search: `pnpm docs:build`, then `pnpm docs:serve`. After a change in `docs/`: `pnpm docs:build`, it fails on a broken link.
- One app: `pnpm --filter <app> test`
- Cross-app tests (needs Docker): `pnpm test:repo`
- Browser tests: `pnpm test:e2e`. Without Docker it skips the webhook tests. Do not run it beside `pnpm test:repo`: they share containers. Once: `pnpm --filter @repo/web exec playwright install chromium`
- Run the stack: `cp .env.example .env && docker compose up --wait`
- Browser tests against compose, as CI runs them: `pnpm test:e2e:compose` (ports 8180 and 9190 must be free)
- Two stacks, under `/demo` and `/shop`: `pnpm test:e2e:base-path` (ports 8180 to 8182, 9190 and 9191 must be free)
- After a new or changed text in the web app: `pnpm --filter @repo/web run i18n:extract`, translate the empty `msgstr` in `apps/web/src/locales/th.po`, then commit `apps/web/src/locales/`.
- After a change to an api route, a shared schema or a socket event: `pnpm spec:generate`, then commit `apps/api/openapi.json` and `apps/api/asyncapi.yaml`.
- After a change to `apps/api/prisma/schema/`: `pnpm --filter @repo/api exec prisma migrate dev --name <name>`, then `pnpm --filter @repo/api generate`. `apps/events` has no migrations: `pnpm --filter @repo/events db:push`, then `generate`.
- Secret scan of the git history (needs Docker): `pnpm secrets:scan`
- Release: `docs/RELEASING.md`. Never move a version tag, and never push with `--tags`.
- Remove all examples: follow "Remove the examples" in `README.md`. A new example adds its paths there.

## Where new code goes

Follow "Where new code goes" in `docs/ARCHITECTURE.md`. Short form:

- Nest code: `apps/<app>/src/<feature>/` with controller, service, repository, prisma-repository, tests. Core api features are registered in `apps/api/src/app.ts`; examples and events features have a module.
- Shared zod schemas: `packages/schemas/src/` (no Nest imports).
- Pages: `apps/web/src/routes/_authed/` for a signed-in page, else `apps/web/src/routes/`; feature parts in `apps/web/src/features/<feature>/`.
- Core queue jobs: `apps/events/src/jobs/<job>/` (jobs that read api data run in api, ADR-0041); example code: `apps/<app>/src/examples/<example>/`, registered in `src/examples.ts`.
- Timed jobs in api: a `JobDef`, listed in `src/main.ts` (core) or `src/examples.ts` (example).
- A new environment variable: `.env.example`, the service in `compose.yaml`, and the config file. For web: `build.args` in `compose.yaml` and an `ARG` in `apps/web/Dockerfile`.

## Rules

- Only `<feature>.prisma-repository.ts` imports Prisma. Exceptions: `apps/api/src/db/db.ts` (the SQLite guard) and `apps/api/src/auth/` (Better Auth's adapter). No tool checks this rule.
- Only `src/config.ts` reads `process.env`. Exceptions: `src/examples/<example>/*.config.ts` (it goes away with the example), `prisma.config.ts` (read by the Prisma CLI) and test helpers (`*.test.ts`, `src/testing.ts`, `scripts/test/`, `apps/web/e2e/`).
- Every route is private unless marked `@Public()`.
- No container opens another container's database.
- Core code never imports from `examples/`; only `src/examples.ts` does. Oxlint checks it.
- Every text a user reads in `apps/web` goes through Lingui: see **Messages** in `docs/ARCHITECTURE.md`.
- Never edit generated files: `src/generated/`, `apps/web/src/api/gen/`, `routeTree.gen.ts`, `openapi.json`, `asyncapi.yaml`.

## Gotchas

- MongoDB must run as a replica set; standalone fails with Prisma P2031.
- `apps/api` uses Prisma 7 and `apps/events` Prisma 6: one Prisma major per package.
- Do not use `pnpm deploy` for an image: the app does not start (ADR-0049).
- Oxlint `typescript/consistent-type-imports` is off: Nest DI needs value imports.
