# Vite+ (`vite-plus`) against pnpm + Turborepo + Vitest + ESLint/Prettier

Run 2026-12-20. Measurements only, no final pick. Code, raw logs and rerun commands: `spikes/vite-plus/` (README there). Summary JSON: `results/vite-plus.json`. Method base: `docs/research/tooling.md` (same skeleton, same bench method).

## 1. Question and candidates

The owner already uses pnpm + Turborepo + Vitest. Question: is Vite+ worth adding or switching to? Fixed picks: NestJS 12 + Fastify, Prisma, React + TanStack Router, pnpm workspace.

| Item | Version (npm, checked 2026-12-20) |
|---|---|
| vite-plus | 1.11.1 (MIT, npm modified 2026-12-18). Bundles Vite core `@voidzero-dev/vite-plus-core` 8.4.4001, Vitest 5.1.2, Oxlint 1.98.0, Oxfmt 0.83.0, tsrs 7.1.0-rc.5, rolldown 1.5.1 |
| turbo / pnpm / Node / Go | 2.11.17 / 11.25.0 / 24.20.0 / 1.27.5 |
| Vitest standalone | 5.1.2 (Vite 8.4.4) |
| @nestjs/core, common, testing | 12.7.3 |
| ESLint / typescript-eslint / Prettier | 10.17.0 / 8.76.0 / 3.10.3 |
| TypeScript | 5.9.3 (as in tooling.md) |

Vite+ was installed as a local devDependency from npm (`pnpm add -Dw vite-plus@1.11.1`). The `curl | bash` installer was not run, so the global `vp` CLI, `vp env` (Node management) and `vp create` were not tried. All commands run as `corepack pnpm exec vp ...`.

## 2. Method

- `spikes/vite-plus/mono/`: copy of the `tooling` skeleton (7 projects: web, api, worker, mcp, api-go, contracts, db). `turbo.json` stays; `vite.config.ts` (4 lines) and a root script `ci` (`vp run -r build && vp run -r test`) were added. The `api-go` `package.json` shim (12 lines) is shared by both.
- Bench `bench/monorepo.mjs`, 5 reps plus a discarded warm-up, runs interleaved by tool (turbo, vp, turbo, vp ...). Per rep: cold (tool cache, `dist`, `bin` removed; `node_modules`, pnpm store, Go caches kept), cached rerun (2nd run), third run in a row, edit in `packages/contracts/spec/openapi.yaml` then rerun, edit in `apps/web/src/pages/Areas.tsx` then rerun. Turbo also ran `--affected` variants (separate edits). Each run is `build` then `test` for all projects. The Go test starts a Mongo 7 container every run (2.8 to 3.3 s here).
- Vite+ has no `--affected`. "Affected" for `vp run` therefore means: edit, then rerun everything and let the cache decide. Turbo was measured both ways.
- After each edit the file is restored and one unmeasured run re-primes the cache with the original state (see 3.1, "one entry per task").
- Machine: Apple M3, 16 GB. Load average during the final run 7 to 19 (8 cores); other agents used the machine. A first run (load 17 to 69, timings 3 to 5 times slower) is kept in `results/monorepo-run1-no-rebaseline.json`; its `web` rows are invalid because of the missing re-prime. All numbers below are from the second run unless stated.

## 3. Results

### 3.1 Task caching: `vp run` vs Turborepo

Medians of 5, min to max in brackets, seconds. Tasks counted as executed = not replayed from cache.

| | Turborepo 2.11.17 (14 tasks) | `vp run` 1.11.1 (17 tasks) |
|---|---|---|
| Cold build+test | 8.88 (7.29 to 27.4; first rep slow) | 7.11 (6.12 to 8.54) |
| 2nd run, nothing changed | 0.28 (0.27 to 0.36), 0 executed | 1.88 (1.85 to 1.97), 3 to 4 executed |
| 3rd run in a row | 0.26 (0.26 to 0.36), 0 executed | 0.59 (0.58 to 0.62), 0 executed |
| After `contracts` spec edit, plain rerun | 7.40 (6.50 to 8.14), 14 of 14 | 6.07 (5.81 to 6.96), 11 of 17 |
| After `contracts` edit, `--affected` | 7.11 (6.80 to 8.11), 14 of 14 | no such flag |
| After `web` edit, plain rerun | 2.10 (1.89 to 2.56), 2 of 14 | 1.71 (1.66 to 2.15), 3 of 17 |
| After `web` edit, `--affected` | 1.90 (1.89 to 2.01), 2 of 14 | no such flag |
| Config lines (non-blank) | `turbo.json` 15 | `vite.config.ts` 4 (+1 root `ci` script) |
| Wall time includes | `corepack pnpm exec` start-up for both | |

Why the numbers differ:
- Task count: Turborepo runs one task per package script (14). `vp run` splits `a && b` scripts into sub-tasks (web `tsc --noEmit && vite build`, contracts `pnpm generate && tsc`, api-go `go generate && go build`), so 17. Docs: "Commands joined with `&&` are split into independent sub-tasks ... Each sub-task is cached separately".
- Scripts are not cached by default: "`package.json` scripts are not cached by default. Use `--cache` to enable caching". I set `run.cache.scripts: true` (1 line). Tasks written in `vite.config.ts` are cached by default.
- The 2nd run executed 3 to 4 tasks: `pnpm generate`, `tsc --noEmit` (web), `go generate`, `go build`. Miss reasons printed by vp: `cache miss: 'dist' added in 'apps/web'`, `'bin' added in 'apps/api-go'`, `'dist' added in 'apps/mcp'`, `'.prettierignore' added in workspace root`. Automatic tracking records directory listings, so a later task that creates `dist` or `bin` in a directory an earlier task listed invalidates it once. The 3rd run has 0 executed. Turborepo declares `outputs` and `inputs` in `turbo.json`, so it hit on the 2nd run.
- With an explicit task and `cache.input`, the miss disappears. Test: `apps/api-go/vite.config.ts` with task `build-go` (`command: 'go build -o bin/api ./cmd/api'`, `cache: { input: ['**/*.go','go.mod','go.sum'], output: ['bin/**'] }`, 8 lines): 2nd run hit, and a hit again after I created `apps/mcp/dist/new.txt`. The same script under auto tracking missed on `'.prettierignore' added in workspace root` (Go reads the workspace root, probably to find `go.work`; inferred). The explicit file was removed after the test.
- Finer than Turborepo after a `contracts` edit: 6 of 17 tasks hit (web `vite build` and the five Vitest runs), because auto tracking sees which files each task read. Turborepo ran all 14, because every package depends on `contracts`. Risk: a task that reads a file the tracker cannot see (a network service, an env value not listed) would be replayed wrongly. Not tested.
- One entry per task. In the first run, after the contracts edit I restored the file and edited `web`: vp reported `cache miss: 'packages/contracts/spec/openapi.yaml' modified` and re-ran 12 of 17, because its cache keeps the last fingerprint. Turborepo kept every hash, so the reverted state hit. That is why the second run has a re-prime step. Docs mention "multi-entry history per key" only for Remote Caching. Not tested further.
- Env: cached tasks run in a clean environment. "Other environment variables are neither visible to the task nor included in the cache fingerprint." `DOCKER_*` is not on the default list ("The defaults do not include platform, container, or credential variables such as `GITHUB_*`, `VERCEL_*`, `NEXT_*`, `DOCKER_*`, or `*_TOKEN`"). My first Go test run failed under `vp run` (`create container: request returned 500 Internal Server Error for API route and version http://%2Fvar%2Frun%2Fdocker.sock/v1.52/images/create?fromImage=docker.io%2Flibrary%2Fmongo&tag=7`); the same task alone passed, and `TESTCONTAINERS_RYUK_DISABLED` was missing in the clean env. Cause not isolated (probably the Ryuk image pull). Fix used: `TESTCONTAINERS_RYUK_DISABLED=true go test ...` as a command prefix in the script (supported on every platform per the docs). Scripts cannot set `cache.env` or `cache.untrackedEnv`; tasks can.
- Reads pnpm workspace deps: yes. Docs: "Workspace package ordering is based on the normal monorepo dependency graph declared in each package's `package.json`", and `-r` "Run the task in every workspace package, in dependency order". Observed: `contracts` ran before `db`, `web`, `api` and `api-go` (devDependency shim).
- Git-based filter (`--affected`): none in `vp run`. `vp run --help` lists `-r`, `-t`, `-w`, `-F/--filter`, `--dry-run`. pnpm-style `[ref]` selectors did not work: `vp run --dry-run --filter '...[HEAD]' build` printed `No packages matched the filter: ...[HEAD]` (with an uncommitted edit in `apps/web`); `pnpm --filter '...[HEAD]' exec pwd` matched `apps/web` on the same tree. The docs say the filter syntax "matches pnpm's `--filter`", but the `[ref]` form is not supported in 1.11.1. `...{apps/web}` (dependents of a directory) works. A grep for "affected", "since" and "changed files" in the bundled docs finds no feature.
- Docker prune equivalent (`turbo prune --docker`): none. Grep of the bundled docs for "prune" finds only `vp pm prune` (the package manager's own prune). The Docker guide gives a multi-stage recipe on `ghcr.io/voidzero-dev/vite-plus` with `vp install --frozen-lockfile` and `vp install --frozen-lockfile --prod`; it copies `package.json pnpm-lock.yaml pnpm-workspace.yaml` only, so it is not workspace-aware. Not tested.
- Remote cache: experimental. Docs: "Remote caching is experimental and currently intended for sharing task outputs across CI runs (sharing with developer machines is not supported yet)". Not tested.

### 3.2 NestJS 12 + Vitest 5: decorator metadata

Service `AppService` with `constructor(private readonly greeter: GreeterService)` (no `@Inject`), `@Module`, test with `Test.createTestingModule({ providers: [GreeterService, AppService] }).compile()`. A second test asserts `Reflect.getMetadata('design:paramtypes', AppService)` equals `[GreeterService]`. Nest 12.7.3, `emitDecoratorMetadata` and `experimentalDecorators` on in `tsconfig.json`.

| Runner | Result | Wall (5 runs, `pnpm exec`) |
|---|---|---|
| Plain Vitest 5.1.2 (Vite 8.4.4, default Oxc transform), project without vite-plus (`nest-plain/`) | 2 of 2 passed, no plugin | 0.53 s each |
| Plain Vitest + `unplugin-swc` 2.0.0 + `@swc/core` 1.16.31 | 2 of 2 passed | not timed |
| `vp test run` (vite-plus 1.11.1) | 2 of 2 passed, no plugin | 0.58 s each |

DI resolves without unplugin-swc, under plain Vitest 5 and under `vp test`. Negative controls (plain, `nest-plain/`):
- `emitDecoratorMetadata: false` in `tsconfig.json`: still passes. `experimentalDecorators: false`: still passes. No `tsconfig.json` at all: still passes. So the Oxc transform inside Vite 8 emits legacy decorators plus metadata by default and does not read these two tsconfig flags (observed, not read from source).
- Turning it off in the Vite config does break it. Config: `oxc: { decorator: { legacy: true, emitDecoratorMetadata: false } }`. Both tests failed:
  - `AssertionError: expected undefined to deeply equal [ [Function GreeterService] ]`
  - `TypeError: Cannot read properties of undefined (reading 'greet')` at `AppService.hello src/app.service.ts:9:25`
  - Nest 12.7.3 did not throw a "can't resolve dependencies" error here; it created `AppService` with `greeter` undefined. Observed in this one case only.
  - The same result under `vp test` with the same config (`nest/vite.nometa.config.ts`).
- So the minimal fix asked for is "none". Do not set `oxc.decorator.emitDecoratorMetadata: false`. unplugin-swc is not needed for this case. Not tested: circular imports, `forwardRef`, ES module `import type` mistakes, the real Fastify bootstrap, e2e with `supertest`/`app.inject`, a project that uses a different tsconfig transform target.

### 3.3 `vp check` vs ESLint + Prettier + tsc

Skeleton: 27 TS/TSX source files in 6 TS packages (tiny). Scope kept equal: lint `src` only (tests and config files are in no tsconfig, so ESLint's project service rejected them). Prettier and Oxfmt both set to `singleQuote`, `printWidth: 80`; Oxfmt needed `sortPackageJson: false` (its default sorted `package.json` keys; Prettier does not). `hyperfine` 7 runs, 2 warm-ups, median (min to max), machine load 3 to 10.

| | Time ms | Peak RSS |
|---|---|---|
| `vp check` (fmt + lint + type check) | 322 (319 to 335), exit 1 (7 findings) | 123 MB |
| `vp lint` / `vp fmt --check` | 279 (275 to 316) / 154 (153 to 158) | 125 MB |
| ESLint 10 (`recommendedTypeChecked`, project service) | 2798 (2749 to 2896), exit 1 (7 findings + 0 parse errors) | 1464 MB |
| Prettier `--check .` | 250 (248 to 251) | 138 MB |
| `tsc --noEmit` over 6 packages (`bench/tsc-all.sh`) | 2390 (2373 to 2405) | 470 MB |
| ESLint + Prettier + tsc, one after the other | 5423 (5358 to 5449) | |

Config size (non-blank lines): Vite+ `vite.config.ts` lint/fmt part about 34 (ignore lists 14, fmt 5, lint options 4, the rest scaffolding); with the 32-rule block that matches ESLint's set, 66. ESLint + Prettier: `eslint.config.mjs` 30 + `.prettierrc` 1 + `.prettierignore` 7 = 38. Dev dependencies: `vite-plus` (one) against `eslint`, `@eslint/js`, `typescript-eslint`, `prettier` (four). `tsc` stays in both (Vite+ docs: "keep `typescript`").

Findings:
- Formatter agreement: after `prettier --write`, Oxfmt with the same options reported 6 diffs: all `package.json` ordering (default `sortPackageJson`), 0 in source files. After setting `sortPackageJson: false`, `prettier --check` and `vp check` both passed on the same 56 files.
- Oxlint default: 111 rules enabled of 889. The ESLint set (`js.recommended` + `recommendedTypeChecked`, from `eslint --print-config`) has 92 rules; 91 exist in Oxlint (only `no-octal` not found), 59 of them are on by default. With defaults, `vp check` found 0 issues where ESLint found 7. After enabling the other 32 as `error` (32 lines in `vite.config.ts`), `vp check` reported the same 7: `typescript/no-unsafe-assignment` (`apps/web/src/lib/api.ts:5`), `no-misused-promises` (`apps/web/src/main.tsx:32`), 5 x `require-await` (`packages/db/src/sqlite.ts`). Rule list: `results/rule-parity.json`. Oxlint's own docs say its default `correctness` category "reports **warnings**" (guide/lint.md).
- Type errors: a deliberate `export const bad: number = 'a'` gives `x typescript(TS2322): Type 'string' is not assignable to type 'number'.` at `packages/db/src/index.ts:23:14` from both `vp check --no-fmt --no-lint` and `tsc` (`error TS2322`).
- tsrs rejects tsconfig that plain TS 5.9 accepts: `apps/web/tsconfig.json` has `"baseUrl": "."` (shadcn init needs the `@/*` alias; tooling.md used it). `vp check` printed: `x typescript(tsconfig-error): Invalid tsconfig ... help: Option 'baseUrl' has been removed. Please remove it from your configuration. Use '"paths": {"*": ["./*"]}' instead. See https://github.com/oxc-project/tsgolint/issues/351`. Fix: delete `baseUrl` (paths relative to the tsconfig work, `tsc` still passes). `vp check` type check is tsrs (TypeScript 7 native port, rc), not the installed TS 5.9.3; behaviour can differ from `tsc`. Differences beyond this one were not hunted.
- Nest decorators (`nest/src/quakes.controller.ts`: `@Controller`, `@Get`, `@Post`, `@Query`, `@Param`, `@Body`, `@Inject('REGION')` on a constructor parameter property): Oxlint parsed it with no parse or decorator errors. But `typescript/consistent-type-imports` (enabled by me) flagged the DI imports: `src/app.service.ts:2:1: error typescript(consistent-type-imports): All imports in the declaration are only used as types. Use `import type`.` and the same for both imports in the controller. typescript-eslint's rule on the same files with `emitDecoratorMetadata: true` reported nothing for them; with `emitDecoratorMetadata: false` it reported the same 3. So typescript-eslint reads the tsconfig flag; Oxlint's rule does not. Applying that autofix (`import type { GreeterService }`) would remove the runtime import that `design:paramtypes` needs and break DI. Keep the rule off for Nest packages (or per-file `overrides`). `typescript/no-extraneous-class` flags empty `@Module` classes in both tools (setting `allowWithDecorator`).
- Rules we lose: none by name (91 of 92 exist); but 32 need explicit enabling, and typed rules need `tsgolint`. JS plugin support exists ("Oxlint has JS plugin support" in guide/lint.md) for plugins without a Rust port; not tested. Rules from other ESLint plugins (`eslint-plugin-react-hooks`, `import`, `jsx-a11y`, `@nestjs`) were not part of this skeleton; Oxlint ships `react`, `import`, `jsx_a11y`, `vitest`, `jest` plugin namespaces in the rule list.

### 3.4 `vp build` vs `vite build` (apps/web, React 19, Tailwind 4)

Hyperfine, 10 runs, 2 warm-ups, median (min to max): `vite build` 238 ms (234 to 291), `vp build` 291 ms (282 to 336). Output: `diff -rq` between the two `dist/` folders: identical (7 asset files, 490,992 B raw, 204,925 B gzip-9). Plain Vite was measured before the pnpm overrides below, `vp build` after, so the Vite instance differs slightly (8.4.4 against core 8.4.4001). The 53 ms gap is the `vp` launcher (inferred; not measured separately).

Gotcha seen first: `apps/web` lists `vite` 8.4.4 directly, and `vp build` stopped with `error: Failed to resolve vite command: GenericFailure, Expected @voidzero-dev/vite-plus-core@8.4.4001, but found vite@8.4.4 at .../node_modules/.pnpm/vite@8.4.4_.../vite/package.json. Run `vp migrate` to align the Vite alias, then run `vp install`.` Fix from the docs (guide/local-cli.md): `pnpm-workspace.yaml` overrides `vite@*: npm:@voidzero-dev/vite-plus-core@8.4.4001` and `vitest@*: 5.1.2` (3 lines). After that `node_modules/.bin/vite` no longer exists in `apps/web`; scripts that call `vite` directly need `vp`. This changes the Vite used by Turborepo tasks too (same install). The Turborepo bench (3.1) ran before the overrides.

### 3.5 Repo health

`scripts/repo-health/health.py`, run 2026-12-20, same window rule as `repo-health.md` (365 days ending 2026-12-20, UTC). Raw: `results/repo-health.json`. Repo list file: `spikes/vite-plus/repos.txt`, run through `bench/repohealth.py` so the shared `repos.txt` was not edited. Scorecard: not scanned (no stored result).

| Repo | Issue first resp. (h, median/p90) | PR first resp. (h) | Issue resolution (days) | PR closure ratio | Releases (all time) | Latest release | Absence factor | Open issues / PRs |
|---|---|---|---|---|---|---|---|---|
| voidzero-dev/vite-plus | 2.9 / 93.7 (27 of 100 answered) | 2.0 / 11.9 | 3.0 / 78.5 (n 801) | 0.98 | 152 (76 prereleases) | v1.11.1, 2026-12-18 | 3 (137 authors, top author 31%) | 109 / 39 |
| voidzero-dev/vite-task | 349.8 / 2345.4 (28 of 100 answered) | 37.0 / 134.2 (7 of 100 answered) | 15.8 / 108.1 (n 161) | 0.90 | 3 (`prebuilt-<sha>` tags only) | 2026-12-16 | 1 (26 authors, top author 68%) | 70 / 65 |

Cadence (GitHub releases API): stable `v1.0.0` on 2026-09-28; `v1.0.0` to `v1.11.1` is 14 stable releases in 12 weeks (one minor about weekly: 1.1.0 2026-10-07, 1.5.0 2026-11-04, 1.9.0 2026-12-03, 1.10.0 2026-12-09, 1.11.0 2026-12-16, 1.11.1 2026-12-18). Before 1.0: 138 pre-1.0 and alpha tags, 40 in March 2026, 30 in February. The sampled "issue first response" figure for vite-plus counts only 27 of 100 sampled issues answered, and 91 of 100 PRs. `vite-task` is where `vp run` lives; its releases are not versioned (`prebuilt-<sha>`), and `vp` pins one in `vite-plus`. Its first-response and absence numbers are much weaker than `vite-plus`'s; they mean the task runner has a small active author group (26 authors in the window).

Funding and ownership (primary sources, fetched 2026-12-20, text checked against the raw HTML):
- Cloudflare, "VoidZero is Joining Cloudflare", by Evan You, dated JUN 4, 2026, https://voidzero.dev/posts/voidzero-cloudflare: "We are excited to announce that VoidZero is joining Cloudflare. Vite, Vitest, Rolldown, Oxc, and Vite+ will remain open-source and MIT-licensed." Also: "Raising venture capital was the most realistic way to make it happen, and so we did." "Casey Aylward from Accel who led both our Seed and Series A, Peak XV, Sunflower Capital, Amplify Partners, PWV, and our angel investors." "we haven't yet solved monetization." "We experimented with a mixed licensing model for Vite+, but it didn't feel right." "started working on Void, a Vite-native deployment platform built on top of Cloudflare."
- So: venture-funded (Seed and Series A led by Accel), now part of Cloudflare, no revenue from Vite+ itself yet per its own statement. The business plan named is Void (a hosted platform).
- Licensing history. Yes, it was commercial at announcement. https://voidzero.dev/posts/announcing-vite-plus, dated OCT 13, 2025: "Though Vite+ will be commercially licensed, it will be source-available." "Vite+ will be free for individuals, open source projects, and small businesses. We plan to offer flat annual license pricing for startups and custom pricing for enterprises." Banner added later: "Vite+ is now free and open source under the MIT license. The commercial licensing model described in this post was dropped before public release." and "Update: Vite+ is no longer planned as a paid product."
- https://voidzero.dev/posts/announcing-vite-plus-alpha, section "MIT License": "We initially considered a paid license for companies when we announced Vite+. We decided that Vite+ can only achieve our mission of making JavaScript developers more productive than ever before when it is truly free and open source. We got tired of debating which features should be paid and how they should be gated ... Therefore, we decided to fully open source Vite+ under the MIT license."
- Git history (`gh api repos/voidzero-dev/vite-plus/commits?path=LICENSE`): `a19e5a36` 2025-10-27 `chore(LICENSE): BUSL-1.1 (#259)` (file text: "# Business Source License 1.1 ... Licensor: VoidZero Inc. ... Additional Use Grant: TBA ... Change Date: Four years from the date the Licensed Work is published ... Change License: TBA"), then `f6c223d2` 2026-02-27 `chore: Switch to MIT License. (#648)`. `vite-task`: same BUSL commit id, then `e0d1add8` 2026-03-04 `chore: Switch to MIT license. (#189)`. Both repos show the same early commit ids; why was not checked. So the source was under BUSL-1.1 (source-available, not open source) on `main` from 2025-10-27 to 2026-02-27 for `vite-plus`, and to 2026-03-04 for `vite-task`. Current license from the GitHub API: MIT for both. I did not check whether any published npm version carried BUSL; `npm view vite-plus license` on 1.11.1 says MIT.
- The WebSearch summary also names "Vite+ 1.0 ... Sep 28, 2026 ... free and open source under the MIT license" (X post); the GitHub release `v1.0.0` is dated 2026-09-28.

### 3.6 Gotchas

- Go app (`apps/api-go`) under `vp run`: works through the same `package.json` shim as Turborepo (build, test, generated types ordered after `contracts` via the devDependency). It is not native: no `go.work` reading and no `go list` graph (moon had that). Observed: shim ran, cached on the 3rd run; auto tracking made `go generate` and `go build` miss once (see 3.1); the Mongo-container Go test is cached and replayed on a hit, so a changed container behaviour is not noticed (the same holds for Turborepo).
- Does `vp` replace pnpm or wrap it? It wraps it. Docs (guide/package-management/index.md): "`vp` detects the workspace's package manager, downloads the selected version when needed, and translates commands and supported options for it." Detection order starts with `packageManager` in `package.json` (guide/package-management/package-manager-selection.md); this repo says `pnpm@11.25.0`. `pnpm-workspace.yaml` and `pnpm install` keep working: all my installs and the overrides used plain pnpm. `vp install` and the Docker image were not run (`vp install` would download a package manager into `~/.vite-plus`; nothing was written there).
- `vp test` always runs Vitest; if the package also has a `test` script use `vp run test` (guide/test.md). `vp build` is the same: built-in, not the script. Two names can collide: "Task names and script names cannot overlap".
- Imports in tests: docs say to import from `vite-plus/test` instead of `vitest`. My Nest test imported from `vitest` and passed under `vp test`; the docs warn this "can pass tests silently while breaking under TypeScript or strict package managers like pnpm". With the pnpm overrides in 3.4 the `vitest` pin makes them one copy.
- Docs files seen only in the bundled copy (`node_modules/vite-plus/docs`, same as https://viteplus.dev/guide/); I did not fetch the website. Date 2026-12-20.

## 4. Data favors

- Caching speed: "no difference found" cold (7.1 against 8.9 s, ranges overlap except turbo's first-rep spike). Data favors Turborepo on an unchanged rerun (0.28 against 1.88 s on the 2nd run; 0.26 against 0.59 s on the 3rd) because it hits at once; data favors `vp run` slightly after a `contracts` edit (6.1 against 7.4 s, 11 of 17 against 14 of 14 tasks) and after a `web` edit (1.7 against 2.1 s), because its tracking skips tasks whose read files did not change.
- Config: data favors `vp run` on size for a tiny repo (4 lines against 15) only if the zero-config scripts mode is accepted; getting 0 executed on the 2nd run needs explicit tasks and `cache.input` (8 lines for one Go task in the test), which erases the saving.
- Affected-only CI and Docker: data favors Turborepo: it has `--affected` and `turbo prune --docker`; `vp run` has neither (`[ref]` filters matched nothing).
- Nest decorator metadata: "no difference found" between plain Vitest 5 and `vp test`; both resolve DI with no SWC plugin. Do not add `oxc.decorator.emitDecoratorMetadata: false`.
- `vp check`: data favors Vite+ on speed (322 ms against 5423 ms and 1.5 GB against 123 MB peak memory for the same 7 findings once 32 rules are enabled). Data favors typescript-eslint on Nest DI safety, because Oxlint's `consistent-type-imports` does not honour `emitDecoratorMetadata` (it would break DI if its autofix ran). Defaults flag 0 of the 7 issues ESLint flags.
- `vp build`: "no difference found" in output (byte-identical); plain Vite is 53 ms faster per run in this app (238 against 291 ms).
- Repo health: data favors `vite-plus` for activity (weekly stable releases, 3 h median issue response, absence factor 3) over `vite-task` (absence factor 1, 350 h median issue response, 3 untagged releases). Licensing: MIT now; BUSL-1.1 on `main` from 2025-10-27 to 2026-02-27. Funding: VC-backed, owned by Cloudflare since 2026-06-04; no revenue from Vite+ yet.

## 5. Open questions and limits

- Timings: one machine, 5 reps, load 7 to 19 in the final run. The skeleton is tiny (27 TS files, 7 projects); gaps of 0.2 to 1 s say little about a large repo.
- Not tested: the global `vp` installer and `vp env` (Node version management), `vp create`, `vp migrate`, `vp pack`, `vp staged` and hooks, Docker builds with the `ghcr.io/voidzero-dev/vite-plus` image, GitHub Actions cache and Remote Caching, `vp install`, Windows, a real Fastify boot of Nest, TanStack Router plugin under `vp dev`, Playwright e2e, cache correctness when a task reads an untracked source.
- The Turborepo bench in 3.1 ran before the `vite`/`vitest` overrides and before Prettier formatted the source; the `vp check` and `vp build` numbers came after. The committed skeleton includes both changes.
- A first bench run at load 17 to 69 is in `results/monorepo-run1-no-rebaseline.json` (turbo cold 22.5 to 50.2 s, vp cold 24.0 to 34.9 s); its `web` rows lack the cache re-prime and are not comparable.
- `typeAware` rules depend on `tsgolint` (a Go binary shipped with Oxlint); I did not check its coverage of Nest-specific patterns beyond the controller above.
- Why `vite-plus` and `vite-task` share the same early `LICENSE` commit id is not explained.
