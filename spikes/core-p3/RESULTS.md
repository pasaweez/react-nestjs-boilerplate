# core-p3: OpenAPI webhooks and inbound raw body (throwaway prototype)

Date 2026-12-22. Paths are repo-relative. The folder was specified as `.spikes/core-p3/`; `.scratch/` was renamed to `scratch/` during the run, so it is `spikes/core-p3/`.
Labels: **Observed** = seen in a run here. **Source** = read in installed package code. **Inferred** = not run.

Versions: Node 24.20.0, pnpm 11.25.0, @nestjs/core and platform-fastify 12.7.3 (npm latest 12.7.4, not tried), @nestjs/swagger 12.1.3 (= npm latest), fastify 5.12.10, zod 4.6.7, better-auth 1.7.31, Prisma 7.10.1 SQLite, standardwebhooks 1.4.2, ajv 8.20.0, ajv-formats 3.0.1, Spectral CLI 6.17.1, @scalar/nestjs-api-reference 1.2.51, Playwright 1.66.1.

## Run

```sh
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd spikes/core-p3/app
corepack pnpm install && corepack pnpm exec prisma db push && corepack pnpm exec prisma generate && corepack pnpm exec tsc -p .
for d in 0 1; do EMIT=1 DECORATOR=$d node dist/main.js & sleep 3; kill $!; wait; done   # writes out/openapi.*.json
node validate.mjs
node broken.mjs                                                                         # writes the negative control
corepack pnpm exec spectral lint out/openapi.config.json -r .spectral.yaml --fail-severity=hint   # ruleset spectral:oas; same for nowebhooks, post, decorator, broken; output in ../spectral.log
# decorator route is live: start with DECORATOR=1, then
curl -w ' %{http_code}' -H 'content-type: application/json' -d '{"type":"user.created","timestamp":"2026-12-22T00:00:00Z","data":{"id":"1","email":"a@example.com","name":null}}' http://127.0.0.1:57803/decorator-hooks/user-created
bash matrix.sh                                                                          # Q2, output in ../q2-matrix.log
# Scalar screenshot: start the server, then: node shot.mjs 0
```

## Q1. Code-first OpenAPI 3.1 `webhooks`

**Built-in support exists** (Source + Observed), which closes the "not tested" note in ADR-0015 and mcp-apidocs.md 3.4. Two built-ins:

| Way | How | Observed |
|---|---|---|
| A. `config.webhooks` (read by `createDocument`) | `createDocument(app, { ...builder.build(), webhooks })` | Block is in the document. No route is created. `DocumentBuilder` has no `addWebhook` method, so it is a spread. |
| B. post-processing | `doc.webhooks = webhooks` | Output identical to A (`config==post True`). Not needed. |
| C. `@ApiWebhook('user.created')` on a controller method | decorator, `@Body({ schema })` | Block is in the document and left out of `paths`, **but the method is also served as a real route**: `POST /decorator-hooks/user-created` returned 201. The prototype has no global guard; in the real app a default-deny guard (ADR-0030) would apply, but the route would still be registered (Inferred). Signature headers are not added by themselves. |

Payload schemas: one registry of zod schemas, `z.toJSONSchema(s, { io: 'output', target: 'draft-2020-12' })`, `$schema` removed (`src/schemas.ts`). Schemas are inline; no `components.schemas`.
With C, swagger's converter output turned `const` into a one-item `enum`. A and B kept `const`.

ajv 2020 + ajv-formats, schema read back from the written JSON (Observed):

```
config webhook.test good true
config webhook.test bad  false /data/message must NOT have fewer than 1 characters
config user.created good true
config user.created bad  false /data/email must match pattern ...; must match format "email"
```
`post` gave the same four lines; `decorator` the same two for `user.created`.

Spectral `spectral:oas` with `--fail-severity=hint` (Observed). `nowebhooks`, `config` (A), `post` (B) and `decorator` (C) each printed:

```
No results with a severity of 'hint' or higher found!
```

 The document sets contact, servers, tags, operationId and description in code; without them ADR-0015's warnings would apply (Inferred).
Negative control (`broken.mjs`): an unknown key in the webhook operation and `type: "strin"` in its schema gave `2 problems (2 errors, 0 warnings, 0 infos, 0 hints)`, both `oas3-schema` under `webhooks.webhook.test.post`, so Spectral does check the block. An earlier run that also removed `responses` from `user.created` reported nothing for that.

Scalar (Observed, screenshot `spikes/core-p3/scalar-webhooks-0.png`): sidebar group "webhooks" lists `webhook.test event` and `user.created event` with a "Webhook" badge, headers, body fields and example. 0 page errors. The origin and version of the UI script the page loads were not determined. One flaw: the header description `v1,<base64 HMAC>` renders as `v1,` (angle-bracket text is dropped), so write it in backticks or without brackets.

Not tested: Orval or other client generation against a document with `webhooks`; the CI drift check; a named `components.schemas` form.

**Data favors** A: pass `webhooks` in the config from a zod registry. No post-processing, no dummy route.

## Q2. Inbound raw body beside Better Auth

**Working config** (Observed):

```ts
const adapter = new FastifyAdapter({ bodyLimit: 65536 });           // global
adapter.getInstance().addHook("onRoute", (r) => {                    // per-route cap, before NestFactory.create
  if (r.url === "/webhooks/tracker") r.bodyLimit = 16384;
});
const app = await NestFactory.create(AppModule, adapter, { rawBody: true }); // leave bodyParser at its default (true)
// handler: new Webhook(secret).verify(req.rawBody, req.headers); map WebhookVerificationError to 401
```

Better Auth is a catch-all Nest controller `@All("api/auth/*")` that builds a Fetch `Request` (`src/controllers.ts`). Passing `req.rawBody` or the re-serialized `req.body` (the `spikes/two-services` code) both worked for JSON and urlencoded sign-in. The controller pattern comes from `spikes/two-services`; the thallesp module was not used.

Matrix (same requests, one server per config):

| Check | rawBody:true | + reserialize in auth | + bodyParser:false | rawBody:false |
|---|---|---|---|---|
| sign-up, sign-in (JSON), get-session | 200 | 200 | 200 | 200 |
| sign-in urlencoded | 200 | 200 | **415** | 200 |
| `/echo` JSON + zod pipe (valid / invalid) | 201 / 400 | 201 / 400 | 201 / 400 | 201 / 400 |
| webhook, valid signature | 200 | 200 | **401 no raw body** | **401 no raw body** |

With `rawBody: true` (the route has `@HttpCode(200)`):

| Request | Status |
|---|---|
| valid signature | 200 |
| one byte changed inside a string (still valid JSON) | 401 |
| same JSON compacted, original signature | 401 |
| same JSON with keys reordered, original signature | 401 |
| no signature headers | 401 |
| `content-type: text/plain` | 401 (no `rawBody`) |
| signed invalid JSON, or signed `{"__proto__":...}` | **400 from the parser, before the verifier** |
| 16384 / 16385 bytes (route cap 16384) | 200 / 413 |
| 65537 bytes to `/api/auth` (global cap 65536) | 413 |
| 16385 bytes to another route | not 413 (cap is per route) |

Raw bytes proof, logged in one request (body has odd whitespace, `\u00e9`, Thai text, `1.0`):

```
{"id":"msg_1","bytes":90,"verifyRawBytes":true,"verifyReserialized":false}
```

Notes for design:
- `bodyParser: false` (as in the better-auth spike) silently disables `rawBody` (Source: `registerParserMiddleware` is skipped; Observed: 401). JSON still parses through Fastify's own parser, so nothing else fails loudly. Keep a test that posts a signed delivery.
- platform-fastify 12.7.3 has no decorator for a per-route `bodyLimit` (Source: `injectRouteOptions` copies config, constraints and schema only). The `onRoute` hook works; match the URL with any global prefix or version, and test the 413, because a wrong URL match fails open to the global cap.
- `rawBody: true` keeps the Buffer on every JSON and urlencoded request, not only this route (Source).
- The JSON parse runs before the signature check. To avoid parsing unauthenticated input, a route-scoped buffer parser would be needed. Not tried.
- `standardwebhooks` 1.4.2 signs a Buffer byte for byte (Source). Its 5-minute timestamp tolerance and `webhook-id` dedup were not exercised here.

**Data favors** `rawBody: true` with the default body parser, plus an `onRoute` cap. No custom content-type parser or Fastify scope is needed.

## Method note

A first Q2 matrix was invalid: zsh did not split the config string, so only the first variable applied. All Q2 results above come from the rerun with `matrix.sh` (bash), which prints the applied env at server start. Auth calls send an `Origin` header; without it, Node `fetch` requests got 403 `MISSING_OR_NULL_ORIGIN`.
