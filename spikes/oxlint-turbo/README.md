# oxlint-turbo spike (2026-12-20)

Report: `docs/research/oxlint-turbo.md`. Summary JSON: `results/oxlint-turbo.json`. Node: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`.

- `mono/`: Turborepo skeleton, no vite-plus. `corepack pnpm install`, then `node_modules/.bin/turbo run build`. Tasks `lint`, `format:check`, `typecheck` (Oxlint, Oxfmt, tsc) and `lint:eslint`, `format:check:prettier`. Three files start with an `eslint-disable` line to make lint exit 0 (remove the first line of `packages/db/src/sqlite.ts`, `apps/web/src/lib/api.ts`, `apps/web/src/main.tsx` to see the 7 findings).
- `nest/`: Nest DI test (`corepack pnpm exec vitest run --config vitest.plain.config.ts`). Fix check: `node_modules/.bin/oxlint -c .oxlintrc.json --type-aware --fix src`, then the test.
- `seeds/`: 6 seeded bugs plus `eslint.config.seed.mjs` and `.oxlintrc.seed.json`. Copy into `mono/apps/web/src/seed/` and `mono/`, then run each linter on that folder.
- `bench/`: `bench.sh`, `bench2.sh`, `edit.py`, `summarize.py`, `repohealth.py` (needs `gh auth`). Raw logs in `results/raw/` (ignored); `results/*.json` kept.
