# Router: React Router framework mode (file routes, SPA) vs TanStack Router (file routes)

Run 2026-12-20. Measurements only, no final pick. Sources with exact quotes: `docs/research/sources/router.md`. Code, raw results and rerun commands: `spikes/router/` (README there). Summary JSON: `results/router-2026-12-20.json` (timings and bundle); type-safety cases in `spikes/router/results/typesafety.json`.

READ THIS FIRST: other agents used the machine during the benchmark. The 1-minute load average at the end of each run was 16.9 to 27.9 on an 8-core M3. Each timing is a median of 5 interleaved runs (RR, TSR, RR, TSR ...) after one discarded warm-up, with min and max beside it. Treat all timings as indicative; one earlier TanStack Router `vite build` printed `built in 826ms`, and the React Router server step printed `built in 289ms` (the client step was not captured), so part of the 3 to 6 s below is load and CLI start-up (inferred, not separated).

## 1. Question and candidates

The owner prefers file-based routing. The earlier spike (`docs/research/tooling.md` 3.2) ran React Router only in library data mode. This spike tests React Router framework mode with file routes against TanStack Router file routes, same 4-page Bangkok weather app. Frontend is a static SPA, backend is NestJS, so React Router runs with `ssr: false`.

| | Candidate A | Candidate B |
|---|---|---|
| Router | React Router framework mode, `ssr: false`, `flatRoutes()` | TanStack Router, file routes, `autoCodeSplitting` |
| Packages | react-router 8.5.5, @react-router/dev 8.5.5, @react-router/fs-routes 8.5.5, @react-router/node 8.5.5 | @tanstack/react-router 1.171.0, @tanstack/router-plugin 1.170.1 |
| Shared | vite 8.4.4, react 19.3.1, @tanstack/react-query 5.108.9, tailwindcss 4.3.5, shadcn 4.24.1 (radix, nova), orval 8.54.0 (react-query client, fetch), zod 4.6.7, TypeScript 5.9.3 | same |

npm `latest` on 2026-12-20 equals the version used for every package above except TypeScript (`latest` 7.1.2, pinned to 5.9.3 as in tooling.md; `@react-router/dev` and `fs-routes` peer ranges allow `^7.0.0`, so TS 7 was not tried either way) and `zod` (4.6.7 resolved). `@tanstack/react-router-devtools` and `@tanstack/zod-adapter` were not used.

## 2. Method

- The app (`spikes/router/`): `shared/` holds an OpenAPI 3.1 spec (login, current weather, PM2.5, stations list, station detail), a mock server on port 56601 (password `secret`; 401 without a Bearer token; 404 for an unknown station), the orval-generated hooks and `getXxxQueryOptions`, and four page components (`Login`, `Dashboard` with weather and PM2.5 cards, `Station`, `Settings`). `sync.sh` copies `shared/src` into both apps, so only the routing glue differs.
- Routes: `/` redirects to `/dashboard`; `/login`; `/dashboard`, `/stations/$stationId`, `/settings?unit=metric|imperial` under a pathless layout `_app` that holds the nav and the auth guard (no token sends you to `/login`). Each data route has a loader that calls `queryClient.ensureQueryData(...)` with the orval options, and the page reads the same data with the orval hook (TanStack Query in both). The station route has its own error boundary. `unit` is validated with zod in both (`metric` when missing or wrong).
- Behaviour check, `bench/e2e.mjs` (Playwright, 8 steps: guard redirect, wrong password, login to dashboard with weather and PM2.5, station param, station 404 error boundary, `?unit=imperial`, click updates URL, `?unit=bogus` falls back). Run on both dev servers and both production builds.
- Benchmark, `bench/bench.mjs 5`: per run and per app, `build` (output dir removed first), `tsc --noEmit` (RR: `react-router typegen && tsc --noEmit`), dev server cold start (Vite cache and `.react-router` removed; time to `GET /` = 200, and time to the login form visible in Chromium), and HMR (3 edits of the route file `login.tsx`, a hidden marker text; time from file write until the DOM shows the new text; per-run median of the 3). Bundle numbers are from the last build (gzip level 9 over `assets/*.js`). Initial load: `bench/initial-load.mjs` (Chromium on a static server with SPA fallback). Type safety: `bench/typesafety.mjs` (edit one file, run `tsc`, restore).

## 3. Results

### 3.1 File-based routing: structure

Route files only (shared pages, shadcn files and CSS left out). Printed by `bench/structure.sh`.

```
RR (react-router 8.5.5, flat routes)       TSR (tanstack 1.171.0)
app/                                        src/
  routes.ts            (3 lines)              main.tsx             (12)
  root.tsx             (21)                   routeTree.gen.ts     (162, generated)
  routes/                                     routes/
    _index.tsx           /                      __root.tsx
    login.tsx            /login                 index.tsx          /
    _app.tsx             layout (pathless)      login.tsx          /login
    _app.dashboard.tsx   /dashboard             _app.tsx           layout (pathless)
    _app.settings.tsx    /settings              _app/
    _app.stations.$stationId.tsx                  dashboard.tsx    /dashboard
react-router.config.ts (2 lines)                  settings.tsx     /settings
                                                  stations.$stationId.tsx
```

| | React Router framework + `flatRoutes()` | TanStack Router file routes |
|---|---|---|
| Route files (excluding root) | 6 in `app/routes/`, flat, dots for nesting | 6 in `src/routes/` plus 1 root; `_app/` is a folder for the layout children (the docs allow flat dots or folders) |
| Non-blank lines: route config + route files + root + router entry | 82 (`routes.ts` 3, `root.tsx` 21, `react-router.config.ts` 2, 6 route files 56), measured with the `clientLoader` guard; 85 with the `clientMiddleware` guard | 83 (`main.tsx` 12, `__root.tsx` 7, 6 route files 64) |
| Route config you write by hand | `routes.ts` = `export default flatRoutes() satisfies RouteConfig;` (3 lines with the imports) plus `react-router.config.ts` (2 lines) | none; plugin line in `vite.config.ts` (1 line) |
| Generated files | `.react-router/types/`: 9 files, 586 lines (gitignored by the template convention); `+types/<route>` per route gives typed `params`, `loaderData`, `ErrorBoundaryProps` | `src/routeTree.gen.ts`: 162 lines, one file, committed, must be present for `tsc` |
| Nested layout | file `_app.tsx` (leading underscore = pathless layout) holds `<Outlet />`; children are named `_app.<name>.tsx` | file `_app.tsx` with `createFileRoute('/_app')` + folder `_app/` for children (or flat `_app.<name>.tsx`) |
| Dynamic param | filename `_app.stations.$stationId.tsx`; `params.stationId` typed from the generated `./+types/_app.stations.$stationId` import | filename `stations.$stationId.tsx`; `createFileRoute('/_app/stations/$stationId')`; `Route.useParams()` typed from the generated tree; the path string in the file is written by the plugin |
| Page shell | `root.tsx` needs `Layout` (html, head, `Meta`, `Links`, `Scripts`, `ScrollRestoration`), `HydrateFallback`, `ErrorBoundary` | `index.html` plus `main.tsx` (router creation, `Register` type declaration) |

Not-written-by-me files RR needed in SPA mode: none beyond the list above (`entry.client.tsx` is optional and was not created; the default is used).

### 3.2 Type safety (exact results, `bench/typesafety.mjs`)

Each case edits one file, runs `tsc` (RR after `react-router typegen`), restores the file.

| Case | React Router framework (typegen) | TanStack Router |
|---|---|---|
| Wrong param name read in the route module | fails: `TS2551: Property 'stationID' does not exist on type '{ stationId: string; }'. Did you mean 'stationId'?` | fails: `TS2339: Property 'stationID' does not exist on type '{ stationId: string; }'.` |
| Wrong param name when linking | `<Link to="/stations/:stationID">` has no `params` prop: `TS2322: Type '{ children: string; to: string; params: ... }' is not assignable to type 'IntrinsicAttributes & LinkProps ...'` (the prop does not exist; `to` is a string). With `href('/stations/:stationId', { stationID: '1' })`: `TS2561: Object literal may only specify known properties, but 'stationID' does not exist in type '{ stationId: string; }'. Did you mean to write 'stationId'?` | fails: `<Link to="/stations/$stationId" params={{ stationID: '1' }}>`: `TS2353: Object literal may only specify known properties, and 'stationID' does not exist in type '{ stationId: string; } \| ParamsReducerFn<...>'` |
| Wrong search param value | `<Link to="/settings?unit=bogus">`: **no error** (the target is a string; this case also had the wrong name `unti`). `setParams({ unit: 'bogus' })`: **no error** (run). `setParams({ unit: 123 })` fails only because `URLSearchParamsInit` rejects a number: `TS2345: Argument of type '{ unit: number; }' is not assignable to parameter of type 'URLSearchParamsInit | ...'`. Route search params have no type tied to the route | fails: `<Link to="/settings" search={{ unit: "bogus" }}>`: `TS2322: Type '"bogus"' is not assignable to type '"metric" \| "imperial" \| undefined'` |
| Wrong search param name | **no error** in a link string (`?unti=bogus`); **no error** for `setParams({ unti: u })` (run; any key is a valid `URLSearchParams` init) | fails: `TS2353: Object literal may only specify known properties, and 'unti' does not exist in type '{ unit?: "metric" \| "imperial" \| undefined; } \| ParamsReducerFn<...>'` (for `<Link search>` and for `navigate({ search })`) |
| Link to a route that does not exist | `<Link to="/nope">`: **no error**. `href('/nope')`: fails: `TS2345: Argument of type '"/nope"' is not assignable to parameter of type 'keyof Pages'.` | fails: `TS2322: Type '"/nope"' is not assignable to type '"/" \| "/login" \| "." \| "/dashboard" \| ".." \| "/settings" \| "/stations/$stationId"'` (same for `navigate({ to: '/nope' })`) |
| Control: valid edit | no error (`href('/stations/:stationId', { stationId: '1' })`) | no error (`search={{ unit: "imperial" }}`) |

Summary: in React Router, route params and loader data are typed through generated `+types` files, and links are typed only when you use `href()`; `<Link to>` and search params are plain strings. TanStack Router types `to`, `params` and `search` on every `Link` and `navigate`. Counts as run (`typesafety.json`, 18 cases): for wrong search value, wrong search name and link to a missing route (the three cases the owner asked about, written in the most direct form per router), React Router gave no error for `<Link to>` strings in 2 cases (`/settings?unti=bogus`, `/nope`) and for 2 `setParams` cases (`unti`, `'bogus'`), and an error for `href('/nope')` and `setParams({unit: 123})`; TanStack Router gave an error in all 5 negative search/route cases (`Link` value, `Link` name, `navigate` name, `Link` to `/nope`, `navigate` to `/nope`) and no error on the control. Two surprises in TanStack Router 1.171.0:
- With zod 4, `validateSearch: z.object({ unit: z.enum([...]).catch('metric') })` (the form the search-params doc shows) made `<Link to="/settings">` fail with `TS2741: Property 'search' is missing in type '{ children: string; to: "/settings"; }' ...`. Changing it to `.default('metric').catch('metric')` fixed it. The doc says "With Zod v4, you should directly use the schema in `validateSearch`" and recommends `.catch()`; I did not test the `@tanstack/zod-adapter` route.
- The `errorComponent` argument `error` was `unknown` under TS 5.9.3 (`TS18046`), so the page needs `error instanceof Error`.

### 3.3 Speed and size (`bench/bench.mjs`, 5 runs, median with min to max)

Build and tsc include CLI start-up under load. `tsc` for RR includes `react-router typegen`.

| | React Router framework, `ssr: false` | TanStack Router |
|---|---|---|
| Production build, ms | 5948 (5480 to 6650) | 4928 (3231 to 5620) |
| `tsc --noEmit`, ms | 9360 (8782 to 10550) | 8651 (6659 to 8720) |
| Dev server ready (`GET /` = 200, cache cleared), ms | 4423 (3502 to 4882) | 2383 (1956 to 5119) |
| Dev: login form visible in Chromium, ms | 8567 (8126 to 8685) | 5445 (4930 to 9079) |
| HMR after editing a route file (per-run median of 3 edits), ms | 172 (109 to 249) | 261 (188 to 281) |
| JS gzip total, all chunks | 162.8 kB, 28 files (496 kB raw) | 140.4 kB, 11 files (438 kB raw) |
| Largest JS chunk, gzip | 67.7 kB (`entry.client`) | 123.0 kB (`index`) |
| CSS gzip | 6.1 kB | 6.1 kB |
| JS fetched on first visit of `/login` (Chromium, static server, gzip) | 144.5 kB in 18 files | 137.7 kB in 5 files |
| JS fetched in the step after login (`/dashboard` route chunks, `initial-load.mjs`, files named in `results/initial-load.jsonl`) | 2.2 kB in 5 files | 1.7 kB in 3 files |
| Load average (1 min) at end of each run | 16.9 to 27.9 | 16.9 to 27.9 (same interleaved loop; per-run values in the JSON) |

Ranges overlap on build, tsc and the TanStack Router dev-ready maximum (5119 ms, one run when load spiked). Dev start is faster for TanStack Router in 4 of 5 runs, and the first-page time is longer for React Router in 4 of 5 runs (8.1 to 8.7 s against 4.9 to 6.4 s; the fourth TanStack Router run took 9.1 s). HMR is faster for React Router (172 against 261 ms; ranges 109 to 249 and 188 to 281 overlap). The size difference comes from structure: React Router splits `entry.client`, `react`, `react-dom`, `components`, and route modules into 28 files, TanStack Router puts React, Query and the router into one 123 kB chunk and splits the route files (0.2 to 3 kB each) off it.

Behaviour check (`bench/e2e.mjs`): 8 of 8 steps pass on both production builds and on both dev servers. One failure to report: on the very first run against the React Router dev server (cold Vite cache) every step failed; the Vite log showed `dependencies optimized: class-variance-authority, cn, radix-ui` followed by `optimized dependencies changed. reloading`, and a second `zod` re-optimization. After that settled, 8 of 8 passed. TanStack Router passed on its first run. One observation each; not repeated.

### 3.4 DX

Route file lines (non-blank) per page, same page components:

| Route | React Router | TanStack Router | What differs |
|---|---|---|---|
| `/login` | 6 | 7 | RR: `export default function` + `useNavigate`; TSR: `createFileRoute('/login')({ component })` |
| `/dashboard` | 11 | 12 | both: `clientLoader` / `loader` with two `ensureQueryData` calls and the page as the component; RR exports `default DashboardPage` directly |
| `/stations/$stationId` | 14 | 14 | RR: `Route.ClientLoaderArgs`, `Route.ComponentProps`, `Route.ErrorBoundaryProps` from the generated types; TSR: `loader({ context, params })`, `Route.useParams()`, `errorComponent` |
| `/settings` (search param) | 9 | 12 | RR: `useSearchParams()` + manual zod parse of `params.get('unit')` (the value is not tied to the route); TSR: `validateSearch` + `Route.useSearch()` + `useNavigate({ from })` |

- Data wiring: React Router uses the route module's `clientLoader` (no server loader is allowed in SPA mode, see 3.5). TanStack Router uses `loader` with `queryClient` passed through `createRootRouteWithContext` and `createRouter({ context })` (that is the 12 lines of `main.tsx` plus 7 of `__root.tsx`). Both preloaded the TanStack Query cache; the page reads it with the orval hook.
- Protected route, first version in both: React Router `clientLoader` in the `_app.tsx` layout that throws `redirect('/login')` (4 lines); TanStack Router `beforeLoad` in the `_app.tsx` layout (3 lines). With no token, `/dashboard` in React Router sent two API requests with no Authorization header before the redirect (`GET /weather/current`, `GET /air/pm25`); TanStack Router sent none (`bench/guard-requests.mjs`). Cause per the docs: React Router runs matched loaders in parallel; TanStack Router calls a parent `beforeLoad` before the child ones. Fix in React Router: `clientMiddleware` in the layout (7 lines with the type import); after it, 0 API requests before the redirect and 8 of 8 e2e steps pass. The benchmark in 3.3 ran with the first (`clientLoader`) version; the guard is not part of any timed step. Both variants are kept in the spike (`results/rr-_app.clientLoader-variant.tsx.txt`).
- Error boundary per route: React Router `export function ErrorBoundary` in the route file (3 lines for the station route); TanStack Router `errorComponent` option (1 line). Both showed the station-404 error in the page, not the root.
- Orval 8.54.0 notes (same in both): `client: 'react-query'` printed `Could not determine the installed @tanstack/react-query version, so hooks are generated for v4` until `override.query.version: 5` was set; the generated `useGetStation` returns a union `StationDetail | Error` (because of the 404 in the spec), so the page narrows on `status === 200` (the first `tsc` run failed with `TS2339` until I did).
- shadcn: `init -t react-router -b radix -p nova -y --no-monorepo -c .` (22 s) and `-t vite` both worked; `add card input label badge` worked in both.
- SPA-mode gotchas (React Router): `build/server/` is still produced with `ssr: false` (15.9 kB `index.js`, 8.5.5), although the doc says the server build "will no longer be generated"; deploy `build/client/` only (not verified further). The root route is rendered at build time, so the doc says code must not touch `window` at first render; I read the token only in loaders and middleware. Dev start spawns a second Node process (`[restart] Relaunching with --conditions=development` in the log).

### 3.5 From the docs (exact quotes in the sources file)

| Question | React Router | TanStack Router |
|---|---|---|
| Is file-based routing the main recommended way? | No, config is the default: "Routes are configured in `app/routes.ts`." and "If you prefer to define your routes via file naming conventions rather than configuration, the `@react-router/fs-routes` package provides a file system routing convention." The default template's `routes.ts` is `export default [index("routes/home.tsx")] satisfies RouteConfig;`. File routes are one supported option in a separate package | Yes: "While file-based routing is the preferred and recommended way to configure TanStack Router, you can also use code-based routing if you prefer." |
| Is SPA mode first-class? | Yes in framework mode: "you can enable 'SPA Mode' by setting `ssr:false` in your `react-router.config.ts` file. This will disable runtime server rendering and generate an `index.html` at build time that you can serve and hydrate as a SPA." It has its own how-to guide and is listed under "Client Side Rendering" in Rendering Strategies. Limits stated: "You cannot include a `loader` in any other routes in your app when using SPA Mode unless you are pre-rendering those pages." and routes must be SSR-safe for the root render. The template default is `ssr: true` with the comment "to enable SPA mode set this to `false`" | Not applicable: it is a client router by default. SSR comes from a separate product (TanStack Start); not read for this spike |

What SSR would add in React Router (docs, not built): `ssr: true` needs "a deployment that supports it" (a Node server for the app, next to NestJS); server `loader` and `action` exports; per-route static pre-rendering (`prerender()` in the config) which "is useful for SEO and performance, especially for deployments without server rendering". The docs also list an experimental `ssr: "unstable_api-only"` mode. For a static SPA served separately from NestJS none of these is needed.

## 4. Repo health (from `docs/research/repo-health.md`, not remeasured; open counts from `gh api` on 2026-12-20)

| Repo | Issue first resp. (h, median / p90) | PR first resp. (h) | Issue resolution (days, median / p90) | PR closure ratio | Release count (window) | Latest release | Absence factor (as in repo-health.md, direction not defined there) | Scorecard | Open issues today (PRs) |
|---|---|---|---|---|---|---|---|---|---|
| remix-run/react-router | 44.5 / 1146.6 | 4.1 / 31.4 | 17.7 / 476.8 | 0.91 | 36 | 2026-12-16 | 2 | 5.9 | 82 (101 PRs); 53 with label `bug` |
| TanStack/router | 9.8 / 518.1 | 7.3 / 18 | 27.8 / 444 | 0.78 | 1841 (monorepo tags, not like for like) | 2026-12-05 | 3 | not scanned | 375 (598 PRs); 3 with label `bug` |

The open counts match the `82 open issues` and `375 open issues` in repo-health.md. Labels are used differently (53 against 3 `bug` labels), so the bug counts do not compare. TanStack/router's closure ratio (0.78) is the lower of the pair; React Router's issue first response is the slowest (44.5 h median).

## 5. Data favors

- File-based routing as the documented main path: data favors TanStack Router, because its docs call file-based routing "the preferred and recommended way", while React Router's docs make `app/routes.ts` config the default and file routes an add-on package (the template does not use it).
- File-route structure: no difference found in size (82 against 83 lines of route code, 6 route files each). TanStack Router has no hand-written route config and one committed 162-line generated file; React Router has a 3-line `routes.ts` and 586 lines of gitignored generated types in `.react-router/`.
- SPA fit: data favors TanStack Router for a static SPA with a separate backend, because it needs no mode switch; React Router framework mode works with `ssr: false` (8 of 8 e2e steps pass) but adds `root.tsx` document code, a `build/server` folder that is not needed, and the rule that routes outside the root cannot have server loaders.
- Type safety: data favors TanStack Router. In TanStack Router all 5 wrong search-value, search-name and missing-route cases failed `tsc`; in React Router the same kinds of mistake gave no error in 4 of 6 cases (`<Link to="/settings?unti=bogus">`, `<Link to="/nope">`, `setParams({unti})`, `setParams({unit: 'bogus'})`); it errored for `href('/nope')` and for `setParams({unit: 123})` (a type error from `URLSearchParams`, not from the route). Wrong param names fail in both (route module read, `href` params, TanStack `Link` params).
- Auth guard: data favors TanStack Router for the simple form (`beforeLoad`, 3 lines, 0 unauthenticated API calls); React Router needs `clientMiddleware` (7 lines) to reach the same result, because the first version sent 2 unauthenticated requests.
- Dev start and first page: data favors TanStack Router (dev ready 2383 against 4423 ms, login form 5445 against 8567 ms, medians under load); HMR favors React Router (172 against 261 ms, ranges overlap).
- Build time and tsc: no difference found (ranges overlap at load 17 to 28).
- Bundle: data favors TanStack Router on total JS (140.4 against 162.8 kB gzip) and on first-visit JS (137.7 kB in 5 files against 144.5 kB in 18 files); data favors React Router on largest chunk (67.7 against 123.0 kB).
- Repo health: no clear difference. React Router has the higher PR closure ratio (0.91 against 0.78) and the newer latest release (2026-12-16 against 2026-12-05); TanStack Router answers issues faster (9.8 against 44.5 h median first response). Absence factor (2 against 3) is not compared: `repo-health.md` says only that it "shows commits and distinct authors behind it" and does not say which direction is better.

## 6. Open questions and limits

- Timings were taken at load 17 to 28; all are indicative. Five runs per app, one warm-up. The TanStack Router dev-ready max (5119 ms) and the first-page max (9079 ms) show one slow run each.
- The RR dev server failed the whole e2e on its first cold visit (dependency re-optimization); one observation, not repeated. `optimizeDeps.include` was not tried.
- Type-safety cases cover one wrong name each, not every API (no `redirect({ to })`, no `useSearch({ from })` misuse, no loader-data type tests). - The TanStack Router `.catch()` against `.default().catch()` issue was seen once with zod 4.6.7; I did not check whether `@tanstack/zod-adapter` removes it.
- The zod-in-RR settings route validates by hand (`unitSchema.parse(params.get('unit'))`); React Router has no built-in typed search params in this version (not searched in the docs beyond what is quoted).
- SSR was not built. React Router `ssr: true`, pre-rendering, TanStack Start, route-level code splitting settings (`autoCodeSplitting` was on; React Router's own splitting is automatic) and `routeDiscovery` options were not compared.
- Large-app behaviour (100+ routes, nested folders against flat dots) was not tested; both apps have 6 route files.
- Orval's `react-query` output was used for both; hey-api and `openapi-fetch` (the tooling.md candidates) were not repeated here.
