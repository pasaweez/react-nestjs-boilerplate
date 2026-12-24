# validation-nest spike (2026-12-20)

Same 2 endpoints (POST /areas with 20 leaf fields, GET /public/stations?district&minPm25&page) in 4 variants on NestJS 12.7.3 + Fastify 5:
- A: class-validator 0.15.1 + class-transformer 0.5.1 + ValidationPipe + @nestjs/swagger 12.1.3 decorators (`src/a`). `a2` = same, with a 9-line exceptionFactory that flattens errors.
- B: zod 4.6.7 + nestjs-zod 5.6.0 (`createZodDto`, `ZodValidationPipe`, `cleanupOpenApiDoc`) (`src/b`).
- N: zod 4.6.7 + Nest 12 built-in `StandardSchemaValidationPipe`, `@Body({schema})`, swagger `standardSchemaConverter` = `z.toJSONSchema` (`src/n`). This is the "C" variant of the brief, but using Nest 12's own hooks, so no hand-written pipe was needed.
- Shared zod schemas: `packages/contracts/src`. React form: `web/WatchAreaForm.tsx`.

Node: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`. Nest 12 is ESM-only, so the package is `"type":"module"`; build with tsc (tsx/esbuild do not emit decorator metadata, so use `dist/`).

```
npm install --legacy-peer-deps     # plain `npm install` fails with ERESOLVE (nestjs-zod peers stop at Nest 11), see results/npm-install-eresolve.txt
npx tsc -p tsconfig.json
node dist/bench/correctness.js     # 28 cases + query coercion -> results/correctness.json
node dist/bench/openapi.js && node bench/oacheck.mjs   # openapi/openapi-{a,b,n}.json, results/openapi-check.json
npx spectral lint openapi/openapi-a.json -r openapi/.spectral.yaml -f json   # same for b, n
npx tsc -p web/tsconfig.json       # frontend + API type-check
node dist/bench/resolver-parity.js # react-hook-form resolver vs API
node dist/bench/tiny.js            # tinybench -> results/tinybench.json
node bench/http.mjs                # autocannon, 16 conns, 5 interleaved runs -> results/autocannon.json
node bench/rss.mjs
SERVER_URL=http://127.0.0.1:3101 DOCS=1 VARIANT=b PORT=3101 node dist/src/server.js &   # /docs Swagger UI, /reference Scalar
node bench/shots.mjs               # screens/swagger-ui.png, screens/scalar.png
node bench/scalar-tryit.mjs        # Scalar "Test Request" with and without bearer
```
Bundle sizes: esbuild commands are in the report (entries in `results/raw/bundle/`, ignored by git).
