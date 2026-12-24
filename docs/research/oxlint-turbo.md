# pnpm + Turborepo + Vitest + standalone Oxlint and Oxfmt (no vite-plus)

Run 2026-12-20. Measurements only, no final pick. Spike: `spikes/oxlint-turbo/` (README there). Summary JSON: `results/oxlint-turbo.json`. Earlier comparison with Vite+: `docs/research/vite-plus.md` (section 3.3 has the 7 issues and the 32 rules).

## 1. Question and versions

Owner chose option 2: keep pnpm + Turborepo + Vitest, take Oxlint and Oxfmt as standalone packages, no `vite-plus`. Questions: does the same lint set work, what do react-hooks, a11y and cycle rules look like, is Nest DI safe, how do Turborepo tasks cache, how close is Oxfmt to Prettier.

| Item | Version (npm, 2026-12-20) |
|---|---|
| oxlint / oxlint-tsgolint / oxfmt | 1.98.0 / 7.1.2000 / 0.83.0 (all latest; same Oxlint and Oxfmt as inside vite-plus 1.11.1) |
| turbo / vitest / pnpm / Node | 2.11.17 / 5.1.2 / 11.25.0 / 24.20.0 |
| Comparison: eslint, typescript-eslint, prettier, typescript | 10.17.0, 8.76.0, 3.10.3, 5.9.3 (typecheck stays tsc 5.9, no tsrs) |
| eslint-plugin-react-hooks, -jsx-a11y, -import | 7.1.1, 6.10.2, 2.32.0 |

## 2. Method

- Copied `vite-plus/mono` and `vite-plus/nest` to `spikes/oxlint-turbo/{mono,nest}`. Removed `vite-plus`, `vite.config.ts` and the Vite overrides in `pnpm-workspace.yaml` (plain Vite 8.4.4 again). Removed unused `nx` and `moon` dev dependencies. Added `oxlint`, `oxlint-tsgolint`, `oxfmt` (`pnpm add -Dw`).
- Per package scripts (6 TS packages; `api-go` has none): `lint`, `format:check`, `typecheck` (Oxlint, Oxfmt, tsc) and `lint:eslint`, `format:check:prettier` (the old way). `turbo.json` has one task for each; `lint` and `typecheck` depend on `^build` because type-aware lint needs the built `@rnb/contracts` types (without a build, Oxlint reported 100+ "error typed" findings in `packages/db`).
- Bench scripts in `bench/`: `bench.sh`, `bench2.sh`, `edit.py`, `summarize.py`. Hyperfine 2.0.0, 5 runs, warm-up 1 (cold) or 2 (cached). Cold = `turbo run <3 tasks> --force --only` (cache ignored, `dist` already built). Cached = same without `--force`. Edit = append a unique comment to `apps/web/src/lib/utils.ts`, rerun, restore.
- Bench state: the 7 real findings would make `lint` exit 1, and Turborepo does not cache failed tasks. So the bench copy has 3 `/* eslint-disable ... */` first lines (`sqlite.ts`, `api.ts`, `main.tsx`); both Oxlint and ESLint honour them. The 7-finding counts below were taken with those lines removed.
- Machine: Apple M3, 16 GB. Other agents loaded it: load average 5.1 at the start of the main bench and 17.6 at the end (my own parallel tasks add to that); the per-task runs below ran at load 35 to 42. Treat times as order of magnitude. Rerun: `bench/bench.sh`, `bench/bench2.sh`, `python3 -I bench/edit.py`, `python3 -I bench/summarize.py`.

## 3. Results

### 3.1 Config: 32 rules, and a preset?

`.oxlintrc.json` has the same 32 rules as `vite.config.ts` in the Vite+ spike, plus `options.typeAware: true` and ignore patterns. Run: `oxlint -c .oxlintrc.json --type-aware apps packages`.

Preset: none found.
- https://oxc.rs/docs/guide/usage/linter/config.html (fetched 2026-12-20, via WebFetch, so the quotes are a summarizer's extracts, not byte-checked): section "Extend shared configs": "Use `extends` to inherit from other configuration files." "Package imports are not supported in the `.oxlintrc.json` format." The page has nothing on ESLint-recommended or typescript-eslint-recommended sets. Section on categories: "By default, Oxlint enables rules in the `correctness` category."
- Installed `node_modules/oxlint/configuration_schema.json`: top-level keys `categories, env, extends, globals, ignorePatterns, jsPlugins, options, overrides, plugins, rules, settings`; no preset key. Local check of the 32 rules by category (`oxlint --rules --format=json`): 16 pedantic, 7 restriction, 5 suspicious, 3 style, 1 nursery. Enabling categories would turn on many more rules than ESLint's set, so no category shortcut.
- https://oxc.rs/docs/guide/usage/linter/migrate-from-eslint.html (fetched 2026-12-20): `npx @oxlint/migrate --type-aware <eslint flat config>` "Converts supported rules to an Oxlint config" and "Preserves rule severities and options". I ran it on `eslint.config.mjs`: it writes 102 explicit rules (and `categories.correctness: off`, one override for TS files), so it is longer, not shorter (hand file: 32 rules, 61 lines). Reported 2 unsupported rules (`no-dupe-args`, `no-octal`). Output kept in `spikes/oxlint-turbo/results/oxlintrc.migrated.json`.

Same 7 issues (`apps/web/src/lib/api.ts:5` no-unsafe-assignment, `apps/web/src/main.tsx:32` no-misused-promises, 5 x require-await in `packages/db/src/sqlite.ts`):

| Config | Findings |
|---|---|
| Hand file, 32 rules, plugins `typescript, oxc, unicorn, import, react, jsx-a11y` | same 7 |
| Hand file, 32 rules, default plugins | same 7 |
| `@oxlint/migrate` output (102 rules) | same 7 |

So the answer is: no shorter config exists; the 32-rule list is the shortest one. `no-useless-assignment` is `nursery` in Oxlint (the migrate tool skips nursery without `--with-nursery`).

### 3.2 react-hooks, a11y, import cycle (apps/web, 6 seeded bugs)

Seeds in `spikes/oxlint-turbo/seeds/` (removed from `apps/web/src` after the test). ESLint config `seeds/eslint.config.seed.mjs` enables only the named rules.

| Seeded bug | Oxlint 1.98.0 rule | eslint-plugin-react-hooks 7.1.1 / jsx-a11y 6.10.2 / import 2.32.0 |
|---|---|---|
| Hook inside `if` | `react-hooks/rules-of-hooks`: found (5:17) | found |
| `useEffect` uses `id`, deps `[]` | `react-hooks/exhaustive-deps`: found (6:10); also warns `react/set-state-in-effect` (default rule, not asked for) | found (7:6) |
| `useState` in plain function `loadThing` | `rules-of-hooks`: found | found |
| `<img>` without alt | `jsx-a11y/alt-text`: found | found |
| `<div onClick>` no key handler | `click-events-have-key-events` and `no-static-element-interactions`: found | found, both rules |
| Import cycle a.ts and b.ts | `import/no-cycle`: found in both files | with `eslint-import-resolver-typescript`: 0 found (6 problems total). With the `node` resolver plus `import/extensions` and `import/parsers` settings: found in both files (8 problems total) |

Oxlint total 8 errors + 1 warning (not timed). Oxlint needed plugins `react`, `jsx-a11y`, `import` in `plugins` (setting `plugins` replaces the default set, so also list `typescript, oxc, unicorn`). ESLint cycle detection: `eslint-plugin-import` 2.32.0 lists ESLint `^9` as its newest peer, and we run ESLint 10; I did not find why the TypeScript resolver found nothing (inferred: resolver or peer range). Result: no rule is missing in Oxlint for these 6 bugs.

### 3.3 Nest safety

`consistent-type-imports` is not in the 32 rules, so it is off; `nest/.oxlintrc.json` also sets it `off` explicitly. Nest test: `vitest run` (plain Vitest 5.1.2).

| Step | Result |
|---|---|
| Vitest before | 2 passed (2) |
| `oxlint -c .oxlintrc.json --type-aware --fix src` | 0 findings, `diff -r` of `src` before and after: no change |
| Same plus `--fix-suggestions --fix-dangerously` | no change |
| Vitest after | `Test Files 1 passed (1)`, `Tests 2 passed (2)` |
| Control: rule `typescript/consistent-type-imports: error`, `--fix` | 3 findings (`app.service.ts:2`, `quakes.controller.ts:2` and `:3`); autofix changed 2 files to `import type { GreeterService } ...` |
| Vitest after control | `Tests 2 failed (2)`: `AssertionError: expected [ [Function Object] ] to deeply equal [ [Function GreeterService] ]` and `Error: Nest can't resolve dependencies of the AppService (?)` |

The control copy was restored (`Tests 2 passed (2)` again). The test covers `AppService` only; `QuakesController` is not run. Which Oxlint rules have an autofix for imports: not listed; I only tested this config.

### 3.4 Turborepo tasks, caching, memory

Tasks: `lint`, `format:check`, `typecheck` for 6 packages = 18 tasks; cache outputs are empty (check-only). Medians of 5, min to max.

| `turbo run ... --only` | Oxlint + Oxfmt + tsc | ESLint + Prettier + tsc |
|---|---|---|
| Cold (`--force`), wall | 2525 ms (2448 to 2833) | 4525 ms (4271 to 4754) |
| Cold, CPU time | 16.9 s | 30.7 s |
| Cached rerun, 18 of 18 hit | 57 ms (54 to 58) | 56 ms (55 to 58) |
| Edit one `apps/web` file, rerun (3 executed, 15 hit) | 1044 ms (1038 to 1188) | 1466 ms (1448 to 1488) |
| Config lines (`turbo.json` 5 tasks) | same | same |

Cold, per task, run alone (load 35 to 42, noisy; first run at load 11 to 15 gave the same order: lint 719 vs 2471, format 497 vs 628, tsc 1874): Oxlint 703 ms (692 to 974), ESLint 3188 (3063 to 3771), Oxfmt 585 (570 to 639), Prettier 720 (708 to 745), tsc 2066 (2033 to 2170). The tsc time is the floor of both columns: `typecheck` is the same task. Peak memory (`/usr/bin/time -l`, MiB, max resident of the largest single process; sums across parallel tasks not measured): Oxlint over `apps packages` 165 to 168, ESLint same scope 1068 to 1104, Prettier 133, Oxfmt 69, tsc `apps/web` 435 to 447. Under turbo the largest single process was 450 MiB (Oxlint column, that is tsc) against 541 MiB (ESLint column).

Notes: failed tasks are not cached in Turborepo, so a repo with open findings reruns lint every time. Type-aware lint needs `dependsOn: ["^build"]` (or built types). Racy-file trap while benchmarking: turbo kept every earlier hash, so repeating an identical edit hit the cache; each edit must differ.

### 3.5 Oxfmt vs Prettier

Same settings: `singleQuote: true`, `printWidth: 80`, Oxfmt `sortPackageJson: false`. Corpus (copies in `/tmp`, run `--write` with each): the mono skeleton, nest src and test, the 6 seeds, `docs/research/*.md` (29 md), `@tanstack/query-core` src, and `@nestjs/common` decorators, pipes, services, interfaces (js and d.ts). 211 files in `diff -rq` after formatting.

- Files whose output differs between the two: 10 of the files in the corpus (9 ts, 1 md; 0 of 133 js, 8 tsx, 18 json, 3 yaml, 1 css). The mono skeleton alone: 0 differ.
- Example (`@tanstack/query-core` `queryCache.ts`, Prettier first): Prettier keeps `Query<TQueryFnData, TError, TData, TQueryKey> | undefined;` on one line; Oxfmt breaks it into `| Query<...>` and `| undefined;` lines. Same pattern in 5 `.d.ts` files and `types.ts` (long union types).
- Example (md, `docs/research/outbox-mongo.md`): in a fenced code block Prettier wraps `db.prepare(` arguments on separate lines; Oxfmt keeps the template literal on the `db.prepare(` line and puts `.all(` arguments on lines after.
- Maturity: https://oxc.rs/blog (fetched 2026-12-20, WebFetch extract) lists "Oxfmt Alpha" (December 1, 2025) and "Oxfmt Beta" (February 24, 2026) and no stable or 1.0 post; Oxlint has "Oxlint v1.0 Stable" (June 10, 2025). So Oxfmt is beta by its own blog; version 0.83.0. https://oxc.rs/docs/guide/usage/formatter.html: "about 99% of files match Prettier's output exactly, and every remaining difference is a recorded divergence." Here: 10 of 211 files differ (95% match) on a corpus heavy on long union types. Its docs make no maturity statement.
- Type-aware linting maturity: installed `oxlint-tsgolint` README: "`tsgolint` is stable and powers Oxlint's type-aware linting mode." (blog "Type-Aware Linting Stable", July 22, 2026).

### 3.6 Editor (docs only, not installed)

- https://oxc.rs/docs/guide/usage/linter/editors.html (fetched 2026-12-20): "Editor extensions use `oxlint --lsp` from your project, so `oxlint` must be installed locally." Fix on save: `"editor.codeActionsOnSave": { "source.fixAll.oxc": "always" }`. Type-aware: "When `oxc.typeAware` is unset, the editor uses the root config's `options.typeAware` value." and "You also need to install `tsrs` or `oxlint-tsgolint` in your project." Extension id `oxc.oxc-vscode`.
- https://raw.githubusercontent.com/oxc-project/oxc-vscode/main/README.md (fetched 2026-12-20), section Oxfmt: `"editor.defaultFormatter": "oxc.oxc-vscode"`, `"editor.formatOnSave": true`, and "Support for `source.format.oxc` as a code action provider." Config: "`oxc.configPath` for Oxlint" and "`oxc.fmt.configPath` for Oxfmt"; "Leave these settings unset (`null`) to let each tool automatically discover configuration files." "Nested configuration lookup is enabled by default".
- So lint on type plus format on save is documented for `.oxlintrc.json` and `.oxfmtrc.json` found by discovery. Not tested: the extension itself, and the exact discovery file names for Oxfmt (the README does not name them).

### 3.7 Repo health (`scripts/repo-health/health.py`, run 2026-12-20, 365-day window to 2026-12-20, raw `results/repo-health.json` in the spike; scorecard not scanned)

| Repo | Issue first resp. (h, median / p90) | PR first resp. (h) | Issue resolution (days) | PR closure ratio | Releases (all time) | Latest release | Absence factor | Open issues / PRs |
|---|---|---|---|---|---|---|---|---|
| oxc-project/oxc | 3.0 / 26.7 (11 of 100 answered) | 11.5 / 24.5 (18 of 100) | 2.2 / 120.2 (n 2229) | 0.94 | 318 | `oxlint_v1.98.0`, 2026-12-14 | 3 (170 authors, top 24.7%; commits capped at 6000) | 738 / 600 |
| oxc-project/tsgolint | 98.0 / 533.4 (21 of 100) | 20.2 / 22.3 (10 of 100) | 2.8 / 158.0 (n 192) | 0.95 | 74 | `v7.1.2000`, 2026-12-17 | 1 (27 authors, top 51.9%) | 66 / 37 |

Same method as `repo-health.md` and the vite-plus numbers: `oxc` is the repo Vite+ takes Oxlint and Oxfmt from, so the Vite+ and standalone options share this risk. `tsgolint` has a single-author-dominated history (absence factor 1) and slow first replies, as `vite-task` did.

## 4. Data favors

- Same lint coverage: no difference found. Hand file, default plugins and `@oxlint/migrate` all find the same 7 issues; no preset exists, so the 32-line block (61-line file) is the minimal config.
- react-hooks, a11y, cycles: no difference found on 6 seeded bugs (Oxlint 6 of 6; ESLint 5 of 6 with the TypeScript resolver, 6 of 6 with the node resolver and 3 settings).
- Nest DI: data favors keeping `consistent-type-imports` off: with it on, `--fix` made the DI test fail 2 of 2; with the 32-rule config `--fix` and `--fix-dangerously` changed 0 files and the test passed.
- Speed: data favors Oxlint + Oxfmt for cold runs (2.5 against 4.5 s over 18 tasks; 17 against 31 s CPU) and for one-file edits (1.0 against 1.5 s); no difference found on a full cache hit (57 against 56 ms). `tsc` is the floor of both.
- Memory: data favors Oxlint (about 165 MiB against about 1.1 GB for ESLint, whole repo).
- Formatting: data favors Prettier for exact output (10 of 211 files differ, long unions and one markdown code block); Oxfmt is beta by its blog.
- Repo health: oxc is active (median issue reply 3 h, absence factor 3, weekly releases); `tsgolint` weaker (98 h, absence factor 1).

## 5. Open questions and limits

- Timings are one machine at changing load (5 to 42); gaps under 0.5 s on 27 TS files say little for a large repo.
- Not tested: the VS Code extension, `oxlint-tsgolint` removed (does type-aware lint fail without it), Oxlint JS plugins, the `@nestjs` ESLint plugin, `--fix` rules beyond this config, `QuakesController` DI at runtime, CI with Turborepo remote cache, `turbo --affected` with these tasks, memory summed across parallel tasks.
- Doc quotes were fetched with WebFetch (a summarizer), except the installed README of `oxlint-tsgolint` and the local schema; I did not diff them against the raw pages.
- The 3 `eslint-disable` lines in the bench copy hide the 7 findings; the committed copy keeps them.

## 6. Minimal config (inline, not tested as written; derived from the tested files)

`.oxlintrc.json` (root; per package scripts use `-c ../../.oxlintrc.json`):

```json
{
  "plugins": ["typescript", "oxc", "unicorn", "import", "react", "jsx-a11y"],
  "options": { "typeAware": true },
  "ignorePatterns": ["**/dist/**", "**/bin/**", "**/gen/**", "packages/contracts/src/schema.ts", "**/test-results/**", "**/test/**", "**/e2e/**", "**/*.test.ts", "**/*.config.ts"],
  "rules": {
    "typescript/ban-ts-comment": "error", "no-array-constructor": "error",
    "typescript/no-empty-object-type": "error", "typescript/no-explicit-any": "error",
    "typescript/no-misused-promises": "error", "typescript/no-namespace": "error",
    "typescript/no-require-imports": "error", "typescript/no-unnecessary-type-assertion": "error",
    "typescript/no-unnecessary-type-constraint": "error", "typescript/no-unsafe-argument": "error",
    "typescript/no-unsafe-assignment": "error", "typescript/no-unsafe-call": "error",
    "typescript/no-unsafe-enum-comparison": "error", "typescript/no-unsafe-function-type": "error",
    "typescript/no-unsafe-member-access": "error", "typescript/no-unsafe-return": "error",
    "typescript/only-throw-error": "error", "typescript/prefer-promise-reject-errors": "error",
    "typescript/require-await": "error", "typescript/restrict-plus-operands": "error",
    "no-case-declarations": "error", "no-empty": "error", "no-fallthrough": "error",
    "no-prototype-builtins": "error", "no-regex-spaces": "error", "no-unexpected-multiline": "error",
    "no-useless-assignment": "error", "no-var": "error", "prefer-const": "error",
    "prefer-rest-params": "error", "prefer-spread": "error", "preserve-caught-error": "error",
    "typescript/consistent-type-imports": "off",
    "react/rules-of-hooks": "error", "react/exhaustive-deps": "error",
    "jsx-a11y/alt-text": "error", "jsx-a11y/click-events-have-key-events": "error",
    "jsx-a11y/no-static-element-interactions": "error", "import/no-cycle": "error"
  }
}
```

`.oxfmtrc.json`:

```json
{ "singleQuote": true, "printWidth": 80, "sortPackageJson": false,
  "ignorePatterns": ["**/dist/**", "**/bin/**", "**/gen/**", "packages/contracts/src/schema.ts", "**/test-results/**", "pnpm-lock.yaml"] }
```

Package `scripts` (each TS package) and root `turbo.json` additions:

```json
"lint": "oxlint -c ../../.oxlintrc.json --type-aware src",
"format:check": "oxfmt --check -c ../../.oxfmtrc.json src",
"typecheck": "tsc --noEmit -p tsconfig.json"
```

```json
"lint": { "dependsOn": ["^build"], "inputs": ["src/**", "tsconfig.json", "$TURBO_ROOT$/.oxlintrc.json", "$TURBO_ROOT$/tsconfig.base.json"], "outputs": [] },
"format:check": { "inputs": ["src/**", "$TURBO_ROOT$/.oxfmtrc.json"], "outputs": [] },
"typecheck": { "dependsOn": ["^build"], "inputs": ["src/**", "tsconfig.json", "$TURBO_ROOT$/tsconfig.base.json"], "outputs": [] }
```

Root `package.json` dev dependencies: `oxlint`, `oxlint-tsgolint`, `oxfmt`, `turbo`, `vitest`, `typescript` 5.9.x. Editor (from the docs, untested) `.vscode/settings.json`: `{ "editor.defaultFormatter": "oxc.oxc-vscode", "editor.formatOnSave": true, "editor.codeActionsOnSave": { "source.fixAll.oxc": "always" } }`. Nest packages: keep `typescript/consistent-type-imports` off.
