# react-nestjs-boilerplate

Domain-agnostic NestJS + React boilerplate. Feature examples live in `examples/` folders (`docs/spec/SPEC.md`). Design: `docs/design/DESIGN.md`. Decisions: `docs/adr/`. Spec: `docs/spec/SPEC.md`. Why each library: `docs/WHY.md`.

## Commands

- Node 24 (`.nvmrc`), pnpm 11 (`packageManager`).
- Install: `pnpm install`
- Build, test, typecheck all: `pnpm build`, `pnpm test`, `pnpm typecheck`
- One app: `pnpm --filter <app> test`
- Cross-app tests (needs Docker): `pnpm test:repo`
- Browser tests (needs Docker): `pnpm test:e2e`. Do not run it beside `pnpm test:repo`: they share containers. Once: `pnpm --filter @repo/web exec playwright install chromium`
- Run the stack: `cp .env.example .env && docker compose up --wait`
- Browser tests against compose, as CI runs them: `pnpm test:e2e:compose` (ports 3000, 3001, 5173, 9090 must be free)
- Lint and format: `pnpm lint`, `pnpm format:check`
- Secret scan of the git history (needs Docker): `pnpm secrets:scan`
- Remove all examples: `pnpm examples:remove`, then run the printed migration step.
- Check the removal on a scratch copy (needs Docker and the compose ports): `pnpm test:examples`. A change to a `src/examples.ts` or its manifest also goes into `scripts/examples-remove.ts` and `scripts/test/fixtures/probe-example/`.

## Where new code goes

Follow `docs/design/DESIGN.md` section 7 ("Folder tree" and "Where new code goes"). Short form:

- Nest code: `apps/<app>/src/<feature>/` with module, controller, service, repository, prisma-repository, tests.
- Shared zod schemas: `packages/schemas/src/` (no Nest imports).
- Pages: `apps/web/src/routes/`; feature parts in `apps/web/src/features/<feature>/`.
- Core queue jobs: `apps/events/src/jobs/<job>/` (jobs that read api data run in api, ADR-0041); example code: `apps/<app>/src/examples/<example>/`.

## Rules

- Only `<feature>.prisma-repository.ts` imports Prisma. Exceptions: `apps/api/src/db/db.ts` (the SQLite guard) and `apps/api/src/auth/` (Better Auth's adapter).
- Only `src/config.ts` reads `process.env`. Exceptions: `prisma.config.ts` (read by the Prisma CLI) and test helpers (`*.test.ts`, `src/testing.ts`, `scripts/test/`, `apps/web/e2e/`).
- Every route is private unless marked `@Public()`.
- No container opens another container's database.
- Core code never imports from `examples/`; only `src/examples.ts` does.
- Never edit generated files (`src/generated/`, `apps/web/src/api/gen/`).

## Gotchas

- MongoDB must run as a replica set; standalone fails with Prisma P2031.
- `apps/api` uses Prisma 7 and `apps/events` Prisma 6: one Prisma major per package.
- `pnpm deploy` needs `--legacy`, then a reinstall in the output folder.
- Oxlint `typescript/consistent-type-imports` is off: Nest DI needs value imports.
