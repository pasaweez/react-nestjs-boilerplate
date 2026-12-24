# orval + TanStack Query spike (2026-12-20)

Question: what does orval's TanStack Query output look like, and does it work with NestJS 12 + Fastify, code-first `@nestjs/swagger` OpenAPI 3.1, and zod via the Nest 12 Standard Schema pipe?

## Versions (checked on the npm registry 2026-12-20)

orval 8.54.0 (`latest`; `next` is 7.3.0, `rc` is 8.0.0-rc.6), @tanstack/react-query 5.108.9, zod 4.6.7, NestJS 12.7.3 + Fastify, @nestjs/swagger 12.1.3, React 19.3.1, vitest 5.1.2, vite 8.4.4, @testing-library/react 16.3.3, jsdom 31.3.0, TypeScript 5.9.3, Node 24.20.0.

## Method

Spike dir: `spikes/orval-query/` (README has rerun commands).

- Server: copy of validation-spike variant N (`StandardSchemaValidationPipe`, `standardSchemaConverter = z.toJSONSchema`), same `/areas` and `/public/stations` plus one added `GET /areas/:id` (so there is a path param). The spec is regenerated from the Nest code (`server/spec.ts`). For the two shared paths it is byte-equal in JSON value to the committed `validation-nest/openapi/openapi-n.json` (checked).
- orval projects in `orval.config.ts`: `single` (`client: 'react-query'`, `mode: 'single'`), `tags` (`mode: 'tags-split'` + separate `schemas` dir), `zod` (`client: 'zod'`, `mode: 'tags-split'`). All use `httpClient: 'fetch'`.
- Frontend: `web/Areas.tsx` (useListStations, useGetArea, useCreateArea). Tests: `test/hooks.test.tsx` (vitest + jsdom + renderHook, real Nest server spawned on port 57100 and stopped by teardown), `test/zodcheck.test.ts`.

## Results

### 1. Generate time and size (hyperfine, 5 runs, 1 warm-up)

| project | wall median | wall min..max | CPU mean | peak RSS | files | lines |
|---|---|---|---|---|---|---|
| single | 1.84 s | 1.49..2.75 | 1.08 s | 115 MB | 1 | 822 |
| tags-split (+model dir) | 1.23 s | 0.84..1.97 | 1.01 s | 119 MB | 29 | 1111 |
| zod (tags-split) | 1.14 s | 0.86..1.53 | 0.95 s | 120 MB | 3 | 303 |
| all three in one run | 1.49 s | 1.09..2.31 | 1.11 s | 126 MB | 33 | 2236 |

Wall time was noisy (stddev 0.3 to 0.5 s; other things ran on the machine). CPU time is stable at about 1 s and is the better number. The order single > tags-split is probably noise; no difference found between modes. Spec: 3 operations, 17 KB.

### 2. Type safety (`tsc --noEmit`, `bench/wrong.sh`, `results/wrong-cases.txt`)

Baseline: pass. Wrong cases:

| case | result |
|---|---|
| body field typo `nmae` in `mutate({data})` | FAIL as wanted: TS2353 unknown property on `CreateAreaBody` |
| path param as string `useGetArea('12')` | FAIL as wanted: TS2769 no overload matches |
| read `area.data.data.title` (not in response) | FAIL as wanted: TS2339 on `GetArea200` |

3 of 3 caught. Note the response is narrowed only after checking `data.status === 200` (the generated type is a union of status-tagged results).

### 3. Runtime (4 tests, all pass)

Real Nest 12 + Fastify server, hooks from `gen/tags`. `useListStations` GET returned 200 with items (minPm25 arrived as a number, total 10). `useCreateArea` POST returned 201, then `useGetArea(id)` returned 200 with the same name. Without a bearer token the POST returned 401, with `radiusKm: 5000` it returned 400.

Important behavior: with `httpClient: 'fetch'` the generated fetch function does not throw on 4xx. The mutation resolves with `{data, status: 401, headers}` and `isError` stays `false` (`results/vitest-run.txt`). Each call site must branch on `status`, or you add a mutator that throws. The error generic `TError` is `void` because the spec declares no body for 400/401/404.

### 4. orval zod vs the backend zod (`bench/zodcheck.ts`, `results/zod-agreement*.json`)

36 inputs: the 28 body cases of the validation spike plus 8 query cases.

| orval config | agree, all | agree, body only |
|---|---|---|
| default | 29/36 | 23/28 |
| `override.zod.strict: { body: true }` | 31/36 | 25/28 |

Default disagreements (orval accepts, backend rejects): `http://` webhook URL, `temperatureMin > temperatureMax`, `notifyWebhook` without `webhookUrl`, unknown key at root, unknown nested key. With `strict` the two unknown-key cases agree. What stays, cannot be expressed in the OpenAPI JSON Schema: the two `superRefine` cross-field rules, and the https-only URL (spec has only `format: uri`).

2 query disagreements come from the test, not from orval: raw strings (`'50'`) fail orval's `zod.number()` because the backend uses `z.coerce`; coercion is not in the spec. With real numbers both agree (case "numbers as numbers").

### 5. Drift

Renamed response field `name` to `title` in `WatchAreaResponse`, rebuilt the server, regenerated spec and orval. `tsc --noEmit` failed at `web/Areas.tsx(29,57): TS2339 Property 'name' does not exist on type 'GetArea200'`. Caught. Limit: the Nest handler returns a plain object and is not type-checked against `WatchAreaResponse`, so the server code still compiled; only the spec changed. Also the check works only because orval is rerun; nothing in this spike runs it automatically.

### 6. Excerpt (`gen/tags/endpoints/areas/areas.ts`, mutation hook)

```ts
export const useCreateArea = <TError = void,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof createArea>>, TError,CreateAreaMutationVariables, TContext>, fetch?: RequestInit}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof createArea>>,
        TError,
        CreateAreaMutationVariables,
        TContext
      > => {
      return useMutation(getCreateAreaMutationOptions(options), queryClient);
    }
// usage (web/Areas.tsx)
const create = useCreateArea({ fetch: { headers: { authorization: 'Bearer demo' } } });
create.mutate({ data: sample });                       // body typed as CreateAreaBody
create.data?.status === 201 && create.data.data.id;    // narrowed by status
const area = useGetArea(id, auth);                     // id: number
```

Each query also gets `getXQueryKey`, `getXQueryOptions`, and a plain `x()` fetch function.

## Pitfalls found

1. `tsc` fails on generated code with `lib: ["DOM"]` only: `gen/.../areas.ts: Property 'entries' does not exist on type 'Headers'`. Add `"DOM.Iterable"` to `lib`.
2. Relative URLs. Default `baseUrl` is `''`, so in jsdom/Node `fetch('/areas')` fails. Fix used: `baseUrl: { getBaseUrlFromSpecification: true }` reads the first `servers` entry (we set it with `DocumentBuilder.addServer`). It worked (URLs became `http://127.0.0.1:57100/...`). Prefer the `runtime` form for per-environment hosts.
3. 4xx does not reject (section 3). Use a custom mutator or check `status`.
4. zod output is loose by default; objects are not strict, and docs say `additionalProperties: false` without `strict` does not fail. Use `override.zod.strict`.
5. Spec weaknesses carry over: ids are `integer` with min/max +-9007199254740991 (from `z.int()`), createdAt carries a long date regex. Not wrong, but noisy.
6. Install: `npm install` with Nest 12 needed `--legacy-peer-deps` (as in the validation spike); with it, vitest 5 started without `vite` installed (`Cannot find package 'vite'`), so add `vite` as a dev dependency explicitly. Vitest also printed "close timed out after 10000ms ... 2 Vite servers" once, with no leftover server process.
7. npm 11 blocked postinstall scripts (scarf, esbuild); generation still worked.
8. Fastify and OpenAPI 3.1: no issue found. The spec came from `setOpenAPIVersion('3.1.0')` and orval parsed it without warnings. I did not test a Fastify-specific orval feature, none was found in the docs read.

## Sources (fetched 2026-12-20 with WebFetch; the tool returns excerpts, so quotes are as returned)

- https://orval.dev/docs/reference/configuration/output, section baseUrl: "Read the base URL from the OpenAPI `servers` field instead of a fixed string." Same section: "Embed a JavaScript expression into generated request URLs so the same build can call different hosts at runtime". Section mode: "Folder per tag with split files". Section httpClient: "HTTP transport used by compatible generated clients. Use `fetch` or `axios` for query clients". Only the first 100000 of 179594 characters were read.
- https://orval.dev/docs/guides/zod, section Unsupported Schemas: "`additionalProperties: false` without [`strict`](/docs/reference/configuration/output#strict) does not fail." Section Zod version: "Orval uses **Zod 4** as its output baseline". Section Limitations: "Some schemas are validated more loosely than the spec says."
- https://orval.dev/docs/guides/react-query, section Intro: "Generate fully typed TanStack Query hooks from your OpenAPI specification." Section Generated Output: "Orval generates one custom hook per path in your OpenAPI specification." The page names no TanStack Query version and does not describe non-2xx handling; sections 3 and 4 above are my measurements.
- npm registry JSON (`npm view`), 2026-12-20, for versions and dist-tags.
- No orval GitHub issues were fetched; no claim here relies on one.

## Data favors

- Types from OpenAPI to hooks: data favors orval `react-query` + `fetch` working with this stack, because 3 of 3 wrong cases and the rename drift were caught by `tsc` and 4 of 4 runtime tests passed.
- `single` vs `tags-split`: no difference found in generate time (about 1 s CPU each); tags-split gives 29 small files, single gives one 822-line file.
- orval zod as a second validator: data favors using it only for shape checks, not as a copy of the backend schema, because it agreed on 29/36 (31/36 with `strict`) and cannot carry cross-field or https-only rules.

## Limits

One spec of 3 operations; no auth mutator, no `useInfiniteQuery`, no mock (msw) generation, no watch mode, no React Router/TanStack Router integration tried. Generate timings are noisy. Repo health of orval is not in `repo-health.md`; not measured here.
