# Validation in NestJS 12 + Fastify: class-validator vs zod

Run 2026-12-20. Measurements only; the owner picks. Sources with exact quotes: `docs/research/sources/validation-nest.md`. Code, raw results, rerun commands: `spikes/validation-nest/` (README there). Summary numbers: `results/validation-nest-2026-12-20.json`. Screenshots: `screens/swagger-ui.png`, `screens/scalar.png`, `screens/scalar-try-it.png`.

## 1. Question and candidates

Which validation library fits the owner's NestJS + Fastify backend, given that zod can share one schema with the React SPA? Versions: Node v24.20.0, `@nestjs/common|core|platform-fastify` 12.7.3, fastify 5.12.10, `@nestjs/swagger` 12.1.3, zod 4.6.7.

| Variant | Stack |
|---|---|
| A | class-validator 0.15.1 + class-transformer 0.5.1 + `ValidationPipe({transform, whitelist, forbidNonWhitelisted})` + `@ApiProperty` decorators. A2 = the same with a 9-line `exceptionFactory` that flattens errors. |
| B | nestjs-zod 5.6.0: `createZodDto`, `ZodValidationPipe` (as `APP_PIPE`), `cleanupOpenApiDoc`. |
| N | zod only, using Nest 12's built-in Standard Schema support: `@Body({ schema })`, `StandardSchemaValidationPipe`, and `SwaggerModule.createDocument(app, cfg, { standardSchemaConverter })` fed by `z.toJSONSchema`. |
| C (brief) | "Plain hand-written pipe + `z.toJSONSchema`": not built. The brief said to build it only if B fails or is unmaintained. B ran, and I found N, which is the same idea with Nest's own hooks and needed no hand-written pipe. N plays the C role. |

nestjs-zod fit with Nest 12 (measured and quoted):
- `npm install` fails: `ERESOLVE ... peer @nestjs/common@"^10.0.0 || ^11.0.0" from nestjs-zod@5.6.0` (`results/npm-install-eresolve.txt`). `npm install --legacy-peer-deps` works. Its `@nestjs/swagger` peer is `^7.4.2 || ^8.0.0 || ^11.0.0` (no 12).
- With that override it compiled and passed every check below on Nest 12.7.3 and swagger 12.1.3. A user reports the same in issue 515. Issues 471 and 515 ask for the peer ranges to include 12 and are open. On `main` the peer ranges on 2026-12-20 still stop at Nest 11. So B works, but relies on an override that npm users must keep.
- Nest 12 is ESM-only ("type": "module" was needed; tsc type errors TS1479 otherwise).
- tsx/esbuild do not emit decorator metadata. With tsx, `ZodValidationPipe` saw no DTO type and let every payload through (my first parity run under tsx returned no 400 for the invalid payloads I looked at: the lines printed all had an empty API error list). Build with tsc for A and B. N passes the schema in the decorator, so it does not depend on metadata (not tested under tsx).

## 2. Method

- One app per variant (`src/a|b|n`), same controllers, same bearer guard, same handlers (`src/common/store.ts`). POST /areas has 20 leaf fields, nested `alerts`, `quietHours`, `prefs`, two cross-field rules (`temperatureMin <= temperatureMax`; `webhookUrl` required when `prefs.notifyWebhook`) and strict objects (unknown keys rejected). GET /public/stations has `district`, `minPm25` (coerced number, 0..1000), `page` (int, default 1).
- Correctness: the 28 cases of `security.md` 3.7 adapted to the weather fields (`bench/cases.ts`: 2 valid, 26 invalid). Requests go through `fastify.inject`. Pass = HTTP 400 and an error whose path equals the expected path. Parsers per variant are in `bench/correctness.ts`: A and N only give message strings, so the path is parsed from the text (A: leading word; N: text before `: `). A body of `null` has no field path; I count a 400 as correct for it.
- OpenAPI: `setOpenAPIVersion('3.1.0')`, contact, server, operationIds and tags set for all variants. Spectral 6.17.1, `extends: ["spectral:oas"]`. `bench/oacheck.mjs` checks 40-odd facts (min/max, lengths, enums, required, nested objects, `additionalProperties`, query params) against the contract.
- Shared schema: `packages/contracts/src` imported by the API (B and N) and by `web/WatchAreaForm.tsx` (react-hook-form 7.94.0 + `@hookform/resolvers` 7.0.24 `zodResolver`).
- Speed: tinybench 6.2.5 on the pipe's `transform` (3 runs, 1.5 s each, 0.5 s warm-up); autocannon 9.0.0, POST /areas, 16 connections, 3 s warm-up per target, then 5 runs x 8 s, interleaved A, B, N for each payload (valid, then 2-error invalid). Logging at error level only.
- Load average: 13.4 at the start of tinybench; 48 to 96 at the end of the autocannon runs (other agents were running). Every timing below is noisy. Load tool: autocannon ran on the same machine, so server and tool share CPU.
- Rerun: see the README commands.

## 3. Results

### 3.1 Correctness (28 cases, 26 invalid)

| | A default | A2 (+ factory) | B nestjs-zod | N native |
|---|---|---|---|---|
| Valid accepted | 2/2 | 2/2 | 2/2 | 2/2 |
| Invalid rejected (400) | 26/26 | 26/26 | 26/26 | 26/26 |
| Error at the expected path | 25/26 | 25/26 | 26/26 | 26/26 |
| Error code returned | 0/26 | 25/26 | 26/26 | 0/26 |

- A first run, before I added `@IsDefined()`: 24/26 rejected. A missing `alerts` or `prefs` object returned 201 (`@ValidateNested()` skips `undefined`). File: `results/correctness-first-run-A-without-IsDefined.json`. The fix is one decorator per nested field (3 added). Anyone who forgets it ships a handler that gets `undefined`.
- A miss at both A rows: `tags[1] ""` is reported on `tags`, not on `tags[1]` (the same miss as in `security.md`: `each: true` reports at the array). A's nested unknown key reads `prefs.property role should not exist`.
- Codes: N has none by default, because a Standard Schema issue holds only `message` and `path`. A has none by default. A2 maps the constraint name (`min`, `isInt`, `isUrl`).

Error body for the same invalid request (`name: ""`, `radiusKm: 5000`), all HTTP 400:

- A: `{"message":["name must be longer than or equal to 1 characters","radiusKm must not be greater than 200"],"error":"Bad Request","statusCode":400}`
- B: `{"statusCode":400,"message":"Validation failed","errors":[{"origin":"string","code":"too_small","minimum":1,"inclusive":true,"path":["name"],"message":"Too small: expected string to have >=1 characters"},{"origin":"number","code":"too_big","maximum":200,"inclusive":true,"path":["radiusKm"],"message":"Too big: expected number to be <=200"}]}`
- N: `{"message":["name: Too small: expected string to have >=1 characters","radiusKm: Too big: expected number to be <=200"],"error":"Bad Request","statusCode":400}`
- B's unknown key error has the parent path (`path: ["prefs"]`, `keys: ["role"]`); I expanded it when scoring.

### 3.2 Query coercion (`results/correctness.json`)

| Request | A | B | N |
|---|---|---|---|
| `?minPm25=50&page=2` | numbers 50 and 2 | numbers | numbers |
| no params | `page` 1 (default applied), `minPm25` undefined | same | same |
| `?minPm25=` (empty) | 200, `minPm25` = 0 | 200, 0 | 200, 0 |
| `?page=1.5` / `?page=0` / `?minPm25=abc` | 400 | 400 | 400 |
| `?foo=1` (unknown param) | 400 (`forbidNonWhitelisted`) | 200, stripped | 200, stripped |

All three coerce and apply defaults. The empty-string case turns into 0 in all three (`Number('')`); none of them treats it as missing. `minPm25=abc` gives 3 messages in A and 1 in B and N.

### 3.3 OpenAPI (`openapi/openapi-{a,b,n}.json`, `results/openapi-check.json`)

| | A | B | N |
|---|---|---|---|
| Version | 3.1.0 | 3.1.0 | 3.1.0 |
| Spectral (errors / warnings) | 0 / 0 | 0 / 0 | 0 / 0 |
| min/max, lengths, enums, required, nested objects, tag item bounds, `format: date-time` | all present, but each one hand-written in `@ApiProperty` | all present, generated | all present, generated |
| Query params (`required: false`, min/max, `default: 1`, `integer`) | correct | correct | correct |
| Named schemas in `components` | 8 | 3 | 0 (inline; `$schema` repeated in each) |
| Missing | `additionalProperties: false` (root and nested) | https-only rule (`format: uri` only) | https-only rule |
| Missing in all three | cross-field rules | same | same |

- B needs `cleanupOpenApiDoc(doc)`. Without it the README says the output is not correct (not tested without it).
- The 201 response `description` is `""` in all three (as in `mcp-apidocs.md`).
- A has the https rule only because I wrote `pattern: '^https://'` by hand next to `@IsUrl({protocols:['https']})`. The two can drift. In B and N the rule comes from one schema, and the emitter loses it (zod `z.url({protocol})`, as `security.md` found).
- In the earlier Nest spike an optional query param came out `required: true` unless `@ApiQuery` was added. Here the DTO form (`@Query() q: Dto`) gave `required: false` in all three, with no `@ApiQuery`.
- Generated example bodies for `z.int()` show `minimum: -9007199254740991` (B and N); Scalar's example POST body in B failed my own API with 400 (`quietHours` example `"string"` does not match the HH:MM pattern).

Docs UI (variant B, Fastify adapter; `screens/`). Setup lines:
```ts
SwaggerModule.setup('docs', app, doc);                                     // Swagger UI, needs @fastify/static 11.0.0
app.use('/reference', apiReference({ content: doc, withFastify: true }));  // Scalar, @scalar/nestjs-api-reference 1.2.51
```
- `@scalar/nestjs-api-reference` works on Fastify with `withFastify: true`; `@scalar/fastify-api-reference` was not needed. Both pages rendered with no console errors (`bench/shots.mjs`; light mode, full page; `screens/swagger-ui.png` 1440x981 and `screens/scalar.png` 1440x3055). Scalar loaded in a browser with network access; whether its script comes from a CDN was not checked (inferred, not captured).
- Scalar "Test Request" (`bench/scalar-tryit.mjs`): the client has a "Bearer Token" field. Auth shows "No authentication selected" in the intro panel until chosen; in the client it was pre-selected as bearer. Send with an empty token sent `Authorization: Bearer` and got 401 from the app. After typing `demo` it sent `Authorization: Bearer demo` and the app answered 400 with its zod error body, shown in Scalar's response pane (`screens/scalar-try-it.png`). So try-it, bearer input and the real response all work. Cookie auth was not tested (the API uses bearer only). Swagger UI "Try it out" was not run.

### 3.4 Shared schema (React + API)

| Check | Result |
|---|---|
| `tsc -p web/tsconfig.json` (form with `useForm<WatchAreaInput>`, `zodResolver`, `register('alerts.pm25')`) and `tsc` on the API | both exit 0 |
| API DTO type equals the form type (`Equal<InstanceType<typeof WatchAreaDto>, WatchAreaInput>`) | true; a deliberately wrong assertion fails with TS2322 (live check) |
| `zodResolver(WatchAreaInput)` vs the API on 27 object payloads | same accept/reject verdict 27/27; identical error paths 25/27. The 2 differences are unknown keys: the resolver reports the parent (`prefs`, root), the API list I expanded to `prefs.role`; same underlying zod issue |
| Class-validator, same schema in the browser | not possible as one schema. The Nest DTO imports `@nestjs/swagger`; bundling it for the browser fails: `Could not resolve "path"` (`@nestjs/swagger/dist/swagger-module.js`). The SPA needs a second class without `@Api*` decorators (class-validator + class-transformer + reflect-metadata in the browser) or a separate validator. A `@hookform/resolvers/class-validator` resolver exists in the installed package; I did not run it. |

Browser bundle (esbuild, minified, `results/raw/bundle/`): zod contracts + `zodResolver` 469,766 B, 98,679 B gzip (full `zod` import, not `zod/mini`); class-validator DTO with the swagger decorators removed + its resolver 74,229 B, 21,736 B gzip (tree-shaken). So zod's SPA cost is about 4.5x higher here. I did not try `zod/mini`.

### 3.5 Speed (indicative)

tinybench, pipe `transform` only, ops/s, 3 runs (range):

| | valid | invalid (2 errors) |
|---|---|---|
| A `ValidationPipe` | 12.5k to 13.7k | 9.8k to 10.4k |
| B `ZodValidationPipe` | 130k to 140k | 23.5k to 23.7k |
| N `StandardSchemaValidationPipe` | 90.7k to 94.3k | 41.4k to 44.4k |
| raw `WatchAreaInput.safeParse` | 143k to 152k | 126k to 140k |

B's invalid path is 5x slower than raw `safeParse`; I did not investigate (it builds a `ZodValidationException`, inferred). A's number matches the 11k to 12k in `security.md`.

autocannon, POST /areas, 16 connections, 5 interleaved runs (rps: median of run medians, min to max; latency in ms: p50 / p99 medians):

| | valid rps | valid p50 / p99 | invalid rps | invalid p50 / p99 |
|---|---|---|---|---|
| A | 1,284 (1,001 to 1,377) | 6 / 102 | 1,432 (304 to 2,531) | 6 / 71 |
| B | 2,304 (1,661 to 4,656) | 3 / 68 | 2,172 (1,083 to 3,112) | 4 / 69 |
| N | 2,350 (2,066 to 3,871) | 3 / 44 | 2,792 (2,040 to 3,587) | 2 / 48 |

B and N were faster than A in 5 of 5 interleaved pairs for both payloads. The gaps are real in direction but the absolute rps is low and varied 2x to 4x between runs because loadavg was 48 to 96. One earlier 5-run pass (loadavg 30 to 37, A and B only) showed the same direction (B faster in 5/5 valid, 4/5 invalid) but was overwritten by this final run. Memory: idle about 130 MiB and about 300 MiB after 3 x 8 s load for both A and B (`results/rss.txt`); no difference found. What limits the numbers: CPU shared with other agents; validation is only part of a request (the A pipe alone is about 75 microseconds per call in tinybench), and I did not profile the rest.

### 3.6 Lines of code (non-blank, non-comment; `wc`-style by script)

| | A | B | N |
|---|---|---|---|
| POST request definition | 39 lines in `dto.ts` (3 nested classes + root); 23 of them contain an `@Api*` annotation. Each line carries 3 to 5 decorators. | about 33 lines of zod in `packages/contracts` (shared with the SPA) + 1 line `class WatchAreaDto extends createZodDto(...)` | same schema, no DTO class (schema passed in `@Body({schema})`) |
| Query definition | 5 lines (3 with `@Api*`) | 6 lines zod | same |
| Response documentation | 17 lines of DTO classes (`StationDto`, `EchoDto`, `StationsPageDto`, `WatchAreaResponseDto`) | 1 line `.extend` + 8 lines zod (`Station`, `StationsPage`) | same |
| Controller file | 39 lines | 34 lines | 36 lines |
| Controller `@Api*` lines | 9 | 9 | 9 |

The A swagger annotations repeat each constraint a second time (`@Min(-90)` and `minimum: -90`). B and N declare each once.

## 4. Repo health

- `colinhacks/zod` (repo-health.md): latest release 2026-10-12, absence factor 1 (578 commits, 125 authors), scorecard 5.5, issue first response 33.6 h median, 144 open issues.
- `typestack/class-validator` (repo-health.md): latest release 2026-02-26, absence factor 2 (11 commits, 6 authors), scorecard 4.7, issue first response 595 h median, 284 open issues, 3 releases in the window.
- `nestjs/swagger`: 26 releases in the window, latest 2026-11-26 (repo-health.md, from `mcp-apidocs.md`).
- `BenLorantfy/nestjs-zod` (not in repo-health.md; `gh api` on 2026-12-20): MIT, not archived, last push 2026-12-16, latest release v5.6.0 on 2026-11-08 (previous: 2026-07-25, 2026-05-15, 2026-04-05, 2026-03-21, 2026-03-11). 191 commits in 12 months: 143 by dependabot, 32 by the owner of the repo, 4 and 2 and 2 by three others, the rest single commits. So the main maintainer wrote about 67% of the 48 human commits (32 of 48). 21 open issues and 13 open PRs. The peer range request for Nest 12 has been open since 2026-08-27 (issue 471) with no release since Nest 12.
- The Nest 12 support for Standard Schema (variant N) is part of `@nestjs/common` 12.7.3 itself, so its upkeep follows Nest.

## 5. Data favors

- Correctness: data favors zod (B or N) because both rejected 26/26 invalid payloads with the right field path 26/26, while class-validator needed an extra `@IsDefined()` per nested object (24/26 without it, 201 on a missing `alerts`) and still reported `tags[1]` at `tags` (25/26). Only B returned an error code by default (26/26); A needs a 9-line factory (25/26); N returns none.
- Query coercion: no difference found; all three gave numbers, default `page` 1, and 400 on `page=1.5`. All three turn `minPm25=` into 0. A rejects unknown query params; B and N ignore them.
- OpenAPI: no difference found in version (3.1.0 for all) or Spectral (0 errors, 0 warnings for all). Data favors B or N for upkeep because constraints are generated from the schema; A needs each constraint written twice and I had to hand-write the https pattern. A named-schema advantage: A and B emit `components.schemas`; N emits none.
- Shared schema: data favors zod because one `WatchAreaInput` type-checked in both the form and the API, the resolver gave the same verdict as the API on 27/27 payloads, and a deliberately wrong type assertion failed. The class-validator DTO could not be bundled for the browser (`Could not resolve "path"`). Cost: 98.7 KB gzip against 21.7 KB gzip for the class-validator bundle.
- Speed: data favors zod (B or N) on pipe throughput (valid payload 130k and 91k ops/s against 13k) and in 5 of 5 interleaved autocannon pairs, but the machine was at loadavg 48 to 96, so the size of the gap is unreliable. Memory: no difference found.
- nestjs-zod vs Nest 12 built-in: data favors N (zod + `StandardSchemaValidationPipe`) over B on dependency risk, because B needs `--legacy-peer-deps` or an `overrides` entry on Nest 12 and its Nest 12 issues are open since 2026-08-27, while N is shipped in `@nestjs/common` 12.7.3. Data favors B over N on errors (B has `code` and a structured `path` array, N has strings) and on named OpenAPI schemas (B 3, N 0). B's package has one main maintainer (32 of 48 human commits). I did not test N under real use beyond these checks.
- Docs UI: Swagger UI and Scalar both render the same document on the Fastify adapter; Scalar needs `withFastify: true` and its try-it with a bearer token returned the app's real 400 body.

## 6. Open questions and limits

- Timings: loadavg 13 to 96, autocannon on the same machine. Rerun on a quiet machine before quoting a ratio.
- `@nestjs/swagger` CLI plugin for A (it can read class-validator decorators and fill `minimum` and similar) was not tried, so A's annotation lines are an upper bound.
- nestjs-zod's own docs claim and `ZodSerializerInterceptor`/`@ZodResponse` (response validation) were not tested; N's `@ApiResponse({standardSchema})` was only used for docs.
- Cross-field rules never reach OpenAPI in any variant. The https-only rule is lost in B and N.
- N's and B's default error strings for unknown keys at the root have no path in N (`Unrecognized key: "isAdmin"`); I parsed it.
- I did not test: `class-validator` in the browser (resolver run), `zod/mini`, Swagger UI "Try it out", cookie auth in Scalar, Mongo or SQLite (this area does not touch the DB), file upload or `multipart` bodies.
- The `web` form was type-checked and its resolver was run in Node; it was not rendered in a browser.
- B's invalid path being 5x slower than raw `safeParse` is unexplained.
- The Nest 12 docs page for the Standard Schema feature was not fetched; N is based on the shipped type files and my run.
