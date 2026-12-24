# vite-plus spike (2026-12-20)

Report: `docs/research/vite-plus.md`. Summary JSON: `results/vite-plus.json`. Node: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`.

- `mono/`: copy of `spikes/tooling/mono` (Turborepo skeleton) with Vite+ added. `turbo.json` and `vite.config.ts` sit side by side. Install: `cd mono && corepack pnpm install`. Root script `ci` = `vp run -r build && vp run -r test` (no `vp` global install needed: `corepack pnpm exec vp ...`).
- `bench/monorepo.mjs`: turbo vs `vp run`. `node bench/monorepo.mjs 5 turbo,vp`. Raw logs in `results/raw/` (ignored), summary in `results/monorepo.json`. `results/monorepo-run1-no-rebaseline.json` is a first run kept for the record (web scenario invalid, see report).
- `bench/tsc-all.sh`, hyperfine commands for `vp check` vs ESLint+Prettier+tsc: see report section 4; output in `results/check*.json`.
- `nest/`: Nest 12 service + `Test.createTestingModule`, run with `vp test` (`pnpm run test:vp`). `nest-plain/`: same code, no vite-plus installed, plain Vitest 5 (`pnpm run test:plain`, `test:plain-swc`). `vite*.nometa.config.ts`: negative control (decorator metadata off).
- `bench/repohealth.py`: runs `scripts/repo-health/health.py` for the two repos in `repos.txt`; output `results/repo-health.json`.
- Build compare: `hyperfine` over `apps/web` `vite build` (before the pnpm overrides) and `vp build` (after), numbers in `results/build-summary.json`.
