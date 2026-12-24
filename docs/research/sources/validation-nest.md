# Sources: validation-nest

Fetched 2026-12-20. All quotes are exact text from the file or API response named. Package files were read from the spike's `node_modules` (installed 2026-12-20); GitHub data came from `gh api`.

## 1. nestjs-zod 5.6.0, package.json (peerDependencies)
- Path: `spikes/validation-nest/node_modules/nestjs-zod/package.json` (same as `npm view nestjs-zod@5.6.0 peerDependencies`).
- Quote, `peerDependencies`: `"@nestjs/common": "^10.0.0 || ^11.0.0"`, `"@nestjs/swagger": "^7.4.2 || ^8.0.0 || ^11.0.0"`, `"rxjs": "^7.0.0"`, `"zod": "^3.25.0 || ^4.0.0"`. `peerDependenciesMeta`: `@nestjs/swagger` optional.
- Used for: Nest 12 / swagger 12 are outside the declared ranges; `npm install` gave ERESOLVE.

## 2. nestjs-zod 5.6.0, README
- Path: `spikes/validation-nest/node_modules/nestjs-zod/README.md`, section "OpenAPI (Swagger) support" and "`cleanupOpenApiDoc`".
- Quotes: "To generate the OpenAPI document, `nestjs-zod` uses [`z.toJSONSchema`](https://zod.dev/json-schema) for zod v4 schemas." and "> Using this function is required when using `@nestjs/swagger` to get the correct OpenAPI output!!"
- Used for: B setup (`createZodDto`, `ZodValidationPipe`, `cleanupOpenApiDoc`).

## 3. nestjs-zod issue 515, "Support NestJS 12 in peerDependencies (@nestjs/common, @nestjs/swagger)"
- URL: https://github.com/BenLorantfy/nestjs-zod/issues/515 (state open on 2026-12-20, opened 2026-11-14 by a user).
- Quotes: "On a NestJS 12 app, `npm install` fails with ERESOLVE, so the only way to install it is an `overrides` entry pointing those peers at the app's own versions (yarn and pnpm only warn)." and "we found nothing that needed a code change, only the peer ranges."
- Used for: confirms my ERESOLVE; a user report that it runs on Nest 12 (matches my run).

## 4. nestjs-zod issue 471, "Nest just release v12"
- URL: https://github.com/BenLorantfy/nestjs-zod/issues/471 (open on 2026-12-20, opened 2026-08-27).
- Quotes: comment by `darky` (author association NONE, 2026-09-09): "You may upgrade NestJS to 12 and remove this package totally in favor of native built-in Zod support". Comment by `akmittal-ds` (2026-10-20): "Looks like the changes are already merged, @BenLorantfy Can a new version be release with the changes". Comment by `maneeshkumarr` (2026-11-15): "Currently, "nestjs-zod@5.6.0" lists NestJS 10 and 11 in its peer dependencies, but does not include NestJS 12."
- Used for: a commenter says Nest 12 changes are merged; I checked `packages/nestjs-zod/package.json` on `main` via `gh api` on 2026-12-20 and its peerDependencies still read `"@nestjs/common": "^10.0.0 || ^11.0.0"` and `"@nestjs/swagger": "^7.4.2 || ^8.0.0 || ^11.0.0"`, so the peer range is not widened. None of these comments is a maintainer statement.

## 5. nestjs-zod GitHub repo data (gh api)
- Commands: `gh api repos/BenLorantfy/nestjs-zod`, `.../releases?per_page=6`, `.../commits?since=2025-12-20T03:29:45Z`.
- Values: `pushed_at` 2026-12-16T18:41:53Z, `archived` false, `license` MIT, `open_issues_count` 34 (21 issues + 13 PRs by search). Releases: v5.6.0 2026-11-08, v5.5.0 2026-07-25, v5.4.0 2026-05-15, v5.3.0 2026-04-05, v5.2.1 2026-03-21, v5.2.0 2026-03-11. 191 commits in 12 months: 143 `dependabot[bot]`, 32 `BenLorantfy`, 4 `timonrieger`, 2 `icernigoj`, 2 `Vahor`, the rest single commits.
- Used for: repo health (nestjs-zod is not in `docs/research/repo-health.md`).

## 6. @nestjs/common 12.7.3, StandardSchemaValidationPipe
- Path: `node_modules/@nestjs/common/pipes/standard-schema-validation.pipe.d.ts`.
- Quote: "Uses a standard schema object (conforming to the Standard Schema spec) attached to the parameter metadata to validate incoming values." Option doc: "@param issues The issues returned by the standard schema validation".
- Path: `node_modules/@nestjs/common/decorators/http/route-params.decorator.d.ts`: "The schema to use to retrieve within the pipes," ... `schema?: StandardSchemaV1;`.
- Used for: variant N (native Nest 12 route).

## 7. @nestjs/swagger 12.1.3, standardSchemaConverter
- Path: `node_modules/@nestjs/swagger/dist/interfaces/swagger-document-options.interface.d.ts`: `export type StandardSchemaObject = StandardSchemaV1 | StandardJSONSchemaV1;` and `standardSchemaConverter?: StandardSchemaConverter;`. Path `.../decorators/api-response.decorator.d.ts`: `standardSchema?: StandardSchemaObject;`.
- Used for: N feeds `z.toJSONSchema` through this hook. The official docs page for this feature was not fetched; the behaviour is from the type files and my run.

## 8. @scalar/nestjs-api-reference 1.2.51
- Path: `node_modules/@scalar/nestjs-api-reference/dist/index.d.ts` and `dist/index.js`.
- Quotes: `withFastify?: boolean;` and `if (givenConfiguration.withFastify) {` returning `(_req, res) => { res.writeHead(200, { "Content-Type": "text/html" }); ...`. README: "[Read the documentation here](https://scalar.com/products/api-references/integrations/nestjs)" (page not fetched).
- Used for: Scalar on the Fastify adapter needs `withFastify: true`; the same package works on Fastify, so `@scalar/fastify-api-reference` was not needed.

## 9. Repo-owned research docs (cited, not remeasured)
- `docs/research/security.md` section 3.7 (28 cases, 26 invalid + 2 valid): zod 26/26, class-validator 25/26 with "the error is on `regions`, not on item 1 (`each: true` reports at the array)", class-validator "no: the class is hand-written, `@IsIn([...])` does not narrow `string`"; zod "https-only `protocol` option is lost" in the emitted schema; tinybench numbers "zod 4 119k / 102k; ... class-validator + class-transformer 11k / 12k".
- `docs/research/mcp-apidocs.md` section 3.3: "Nest: the optional `minMag` query param is emitted as `required: true, type: string` unless `@ApiQuery` is added; success responses get `description: \"\"`". Nest + swagger needs `setOpenAPIVersion('3.1.0')`; Spectral raw 0 / 8 for Nest.
- `docs/research/repo-health.md` rows: `colinhacks/zod` latest release 2026-10-12, absence factor 1 (578 commits, 125 authors), scorecard 5.5, issue first response 33.6 h median; `typestack/class-validator` latest release 2026-02-26, absence factor 2 (11 commits, 6 authors), scorecard 4.7, issue first response 595 h median, 284 open issues.
- `docs/research/plan.md` section 22, 2026-12-20 owner pick: "backend = TypeScript, NestJS with the Fastify adapter".
