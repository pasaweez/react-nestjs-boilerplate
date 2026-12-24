# MCP server SDKs and API docs as code

Run date 2026-12-19. Measurements only, no final pick. Sources with quotes: `docs/research/sources/mcp-apidocs.md`. Code, raw outputs and rerun commands: `spikes/mcp-apidocs/` (README there). No speed benchmark was run. Database: SQLite file only.

## 1. Question and candidates

1. Which MCP server SDK fits a separate Quake Watch MCP server (tools `quakes_near`, `add_watch_area`, resource `quake://{id}`, stdio and Streamable HTTP)?
2. Which way of producing API docs keeps the OpenAPI file in git, checked in CI, and easy for agents to read?

| Area | Candidate | Version |
|---|---|---|
| MCP | Official TS SDK v2 (`@modelcontextprotocol/server` + `/node`) | 2.6.0, node 2.1.3, zod 4.6.7 |
| MCP | Official Go SDK `modelcontextprotocol/go-sdk` | v1.9.1 |
| MCP | `mark3labs/mcp-go` | v1.10.0 |
| MCP check tool | MCP Inspector, CLI mode (`mcp-inspector --cli`) | 2.20.0 |
| API docs | NestJS + `@nestjs/swagger` (code-first) | nest 12.7.3, swagger 12.1.3 |
| API docs | Hono + `@hono/zod-openapi` (code-first) | hono 5.0.3, zod-openapi 1.6.4 |
| API docs | Fastify + `@fastify/swagger` (JSON schema) | 5.12.10, 9.10.0 |
| API docs | Go huma (code-first) | v2.41.0 |
| API docs | Go swaggo/swag (comments), stable and v2 | v1.16.6, v2.0.0-rc6 |
| API docs | Spec-first: OpenAPI 3.1 YAML + oapi-codegen + openapi-typescript/openapi-fetch | v2.9.0, 7.13.0, 0.17.0 |
| Lint | Spectral CLI, `spectral:oas` | 6.17.1 |
| Lint | AsyncAPI CLI | 6.3.1 |

Environment: Node v24.20.0, Go 1.27.5, Mac M3, no Docker containers used.

Spec facts (sources file): latest MCP revision in the spec repo is **2026-07-28** (folder list: 2024-11-05, 2025-03-26, 2025-06-18, 2025-11-25, 2026-07-28, draft). Transports are stdio and Streamable HTTP. Auth is "OPTIONAL"; for HTTP it is OAuth 2.1 resource-server style (Protected Resource Metadata RFC 9728 "MUST", 401 on bad token, audience check "MUST"); for stdio "SHOULD NOT follow this specification, and instead retrieve credentials from the environment". Streamable HTTP "MUST validate the `Origin` header". 2026-07-28 removed the `initialize` handshake and `Mcp-Session-Id` and added `server/discover`. The TS SDK `main` is v2 (implements 2026-07-28); v1 `@modelcontextprotocol/sdk` 1.32.3 is still npm `latest` and gets fixes for 6 months after 2026-07-27. I built on v2 because it is the line the README calls stable.

## 2. Method

- MCP: same server three times over one SQLite file (`data/seed.py`, 201 quakes). Tools take lat, lon, radiusKm, minMag; `add_watch_area` inserts a row; resource template `quake://{id}`. Each runs `MODE=stdio` or `MODE=http` (Streamable HTTP, optional bearer token). `inspector/verify.sh` runs 5 Inspector CLI calls per transport: `tools/list`, call each tool, `resources/templates/list`, `resources/read`. `inspector/extra.sh` adds a bad-argument call (lat=200), a missing resource, and raw `curl` for `initialize` (2025-11-25) and `server/discover` (2026-07-28).
- API docs: one contract subset (GET /public/quakes, GET and POST /me/areas with bearer auth and field validation) in 7 builds. `smoke.mjs` runs 7 checks per server. Specs are committed in `apidocs/specs/`. Spectral: `extends: ["spectral:oas"]`, counts before and after I added the metadata the rules ask for. Drift check: `apidocs/drift.sh <option> --prove` regenerates the spec, diffs against the committed file, and the proof mutates one response field (`place` renamed `placeName`) in code without updating the spec.

## 3. Results

### 3.1 MCP, Inspector calls (5 calls each = tools/list, 2 tool calls, templates/list, resources/read)

| Server | stdio | Streamable HTTP | HTTP + bearer (token sent) | HTTP + bearer (no header) |
|---|---|---|---|---|
| TS SDK 2.6.0 | 5/5 | 5/5 | 5/5 | 0/5 (401) |
| Go SDK 1.9.1 | 5/5 | 5/5 | 5/5 | 0/5 (401) |
| mark3labs 1.10.0 | 5/5 | 5/5 | 5/5 | 0/5 (401) |

"No header" failure is the right outcome. The Inspector CLI printed `{"error":{"code":"auth_required","message":"Interactive OAuth requires a TTY on stdin or stderr ... use --stored-auth-only."}}` (exit 3): it treats any 401 as an OAuth start, so a static bearer works only with `--header "Authorization: Bearer ..."`.

Exact errors met while building:
- Go SDK: first build panicked at start: `panic: AddTool: tool "quakes_near": input schema: ForType(main.NearIn): tag must not begin with 'WORD=': "latitude,minimum=-90,maximum=90"`. The `jsonschema` struct tag takes a description only; bounds cannot go in it. Fixed by moving range checks into the handler (output kept in `inspector/out/first-attempt-errors/`). Inspector then reported `server_exited / Connection closed` (stdio) and `unreachable / fetch failed / other side closed` (HTTP): a panic at registration looks like a dead server from the client side.
- TS SDK: bearer gate returned 401 `Token has no expiration time` until the verifier returned `expiresAt`. The Go SDK has the same rule (`AllowMissingExpiration` to opt out).

### 3.2 MCP, code and features (measured from the spike files)

| | TS SDK 2.6.0 | Go SDK 1.9.1 | mark3labs 1.10.0 |
|---|---|---|---|
| Lines (one file, both transports, optional bearer, `wc -l`) | 77 | 157 | 158 |
| Input schema declared by | zod object (Standard Schema), min/max kept in the emitted JSON Schema | Go struct + `json` tags, schema inferred; `jsonschema` tag = description only; output schema inferred too | builder calls `mcp.WithNumber("lat", mcp.Required(), mcp.Min(-90), mcp.Max(90))`; `WithInputSchema[T]()` and raw schema also exist |
| Bounds enforced by the SDK at call time | yes: `lat=200` gave `isError` "Input validation error: ... Too big: expected number to be <=90" | no (no bounds in schema); my handler returned `invalid arguments` | no: `lat=200` returned `{"quakes":[]}`, success, not an error |
| `tools/list` bounds in schema | `minimum`, `maximum`, `exclusiveMinimum`, JSON Schema 2020-12 | none | `minimum`, `maximum`, `default` |
| Tool order in `tools/list` | declaration order | alphabetical (`add_watch_area` first) | n/a (checked one tool) |
| Resource template | `ResourceTemplate('quake://{id}')` | `AddResourceTemplate` + `ResourceNotFoundError(uri)` | `AddResourceTemplate`, `NewResourceTemplate` |
| Missing resource error code | -32603 (my generic `Error`) | -32602 with `uri` in data | -32603 (my generic error) |
| HTTP auth offered | `requireBearerAuth({verifier, requiredScopes, resourceMetadataUrl, expectedResource})` in `@modelcontextprotocol/server` (web-standard) and `/express`; 401 + `WWW-Authenticate: Bearer error="invalid_token"...scope="mcp"`; PRM router in `/express` | `auth.RequireBearerToken(verifier, {ResourceMetadataURL, Scopes})` middleware; `Www-Authenticate: Bearer scope="mcp"` | none found in `server/`; `protected_resource.go` serves RFC 9728 metadata; I wrote an 8-line header check (no scopes, no WWW-Authenticate error code) |
| Origin / Host check (spec MUST on Origin) | docs: handler "validates no `Host` header, no `Origin` header, and no token"; helpers `localhostHostValidation` / `localhostOriginValidation` exist, I did not wire them in the spike | built in: localhost bind with non-localhost Host gets 403 (`DisableLocalhostProtection` turns it off); I did not test Origin | `http_localhost.go` present (loopback Host check); not tested |
| Era on the wire (curl `initialize` 2025-11-25 / `server/discover` 2026-07-28 with `Mcp-Protocol-Version` + `Mcp-Method` headers) | both work; discover `supportedVersions: ["2026-07-28"]` | `initialize` works; discover lists 2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05 (no 2026-07-28 although the package constant is 2026-07-28) | both work; discover lists 2026-07-28 and four older |
| Without `Mcp-Protocol-Version` header, `server/discover` | error -32020 "the request headers and body disagree" | error -32020 | error -32020 |

All three answered Inspector 2.20.0, which connected with the older `initialize` flow (inferred from the successful calls; I did not capture the Inspector's own wire messages).

### 3.3 API docs: spec version, Spectral, drift proof

Spectral counts (errors/warnings): "raw" = first build with only summary/tags filled; "metadata added" = after adding operationId, description, servers, contact, tag descriptions (rules `operation-operationId`, `operation-description`, `operation-tag-defined`, `oas3-api-servers`, `info-contact`, `info-description`). Files: `apidocs/results/spectral-raw-before-polish.txt`, `spectral-after-polish.txt`.

| Option | Emits | Spectral raw | Spectral, metadata added | Drift check proof (baseline, changed field, revert) | Spike lines (code only) |
|---|---|---|---|---|---|
| NestJS + @nestjs/swagger | OpenAPI **3.1.0** (needs `setOpenAPIVersion('3.1.0')`; default not checked) | 0 / 8 | 0 / 0 (needs email in `setContact`; empty email gave 1 error) | OK, DRIFT (exit 1), OK | 78 + 15 gen |
| Hono + zod-openapi | **3.1.0** (`getOpenAPI31Document`) | 0 / 12 | 0 / 0 | OK, DRIFT, OK | 52 + 3 |
| Fastify + @fastify/swagger | **3.1.0** (`openapi: '3.1.0'` option) | 0 / 12 | 0 / 0 | OK, DRIFT, OK | 53 + 5 |
| Go huma | **3.1.0** by default | 0 / 9 | 0 / 0 | OK, DRIFT, OK | 122 |
| swaggo v1.16.6 (stable) | **Swagger 2.0 only** | 0 / 9 | 0 / 0 (as Swagger 2.0) | OK, DRIFT, OK | 162 |
| swaggo v2.0.0-rc6 `--v3.1` | **3.1.0** (release marked non-prerelease on GitHub, but the tag is rc6) | **1** / 9 (`externalDocs.url` empty string fails `format: uri`) | 0 / 0 after adding `@externalDocs.url` | OK, DRIFT, OK | 160 |
| Spec-first YAML + oapi-codegen + openapi-typescript | **3.1.0** (hand-written) | 0 / 0 | n/a (written with the metadata) | OK, DRIFT, OK (generated Go + TS compared) | 193 YAML + 63 Go handler + 6 config; generated 679 Go + 244 TS |

Exact drift command (any option; Hono shown): `./spikes/mcp-apidocs/apidocs/drift.sh hono --prove`. The check itself is `./drift.sh hono`: it runs `node gen.mjs`, diffs against `specs/hono.openapi.json`, exit 1 on any difference. Output of the changed field (saved in `results/prove-hono.txt`):

    [hono] DRIFT: generated spec differs from specs/hono.openapi.json:
    -          "place": {
    +          "placeName": {
    RESULT hono baseline=0 mutated=1 reverted=0 (want 0,1,0)

All 7 options gave 0,1,0. In CI the same line is a step that runs the generator and `git diff --exit-code specs/`.

Spec-first has a second drift layer that code-first does not: regenerating from a changed spec breaks the handler build. I renamed `place` in the YAML and ran oapi-codegen: `go build` failed with `./main.go:23:60: unknown field Place in struct literal of type api.Quake`. I renamed `radiusKm` in the request body, regenerated the TS types, and `tsc` failed with `error TS2353: ... 'radiusKm' does not exist in type '{ name: string; lat: number; ... radiusMeters: number; ...}'` in the client call. So the client (C2) fails at type-check, not only at diff.

Contract smoke (`apidocs/results/smoke.txt`, `smoke-fastify-rerun.txt`): 7 checks, my spike code. Hono, Nest, spec-first: all pass. Fastify: one failure at first (body validated before my auth hook; fixed with `preValidation`), then all pass. huma: validation failures return **422** `application/problem+json` with `errors[].location`, not my contract's 400 `{errors:[{field,message}]}`, and validation runs before the auth check (an unauthenticated POST gets 422, not 401); the generated spec does document 422. swaggo (both): the tags only document, nothing validates; an invalid body returned 201. These are differences in how each tool works, not failures of the doc output.

Spec quality notes found by reading the 7 specs:
- Nest: the optional `minMag` query param is emitted as `required: true, type: string` unless `@ApiQuery` is added; success responses get `description: ""`; schema names come from class names.
- Hono: `z.coerce.number().optional()` is emitted as `type: ["number","null"]` for an optional query param.
- Fastify: without `refResolver` the shared schemas were named `def-0`, `def-1`, `def-2`; with `refResolver: { buildLocalReference: ... json.$id ... }` they are `Quake`, `AreaInput`, `Area`. Responses get `description: "Default Response"` unless set.
- huma: adds a `$schema` property to every object schema and a `$schema` link header by default; `number` gets `format: double`.
- oapi-codegen: `type: number` without a format becomes Go `float32` (`Lat float32`); set `format: double` for `float64`. Bounds (`minimum` etc.) are not generated into types or checks; I hand-wrote validation in the handler (63-line server validates 2 fields only).
- swaggo: `required` comes from `validate:"required"` tags; with my tags `minMagnitude` and `id` were not listed as required.

### 3.4 AsyncAPI 3 and webhooks

- `asyncapi/asyncapi.yaml` (73 lines): channels `quake.new`, `area.alert`, operations `receive`, one server, one security scheme. `npx @asyncapi/cli validate`: "File asyncapi/asyncapi.yaml is valid but has ... governance issues", one info-level item: `asyncapi-latest-version ... recommended update to the "3.1.0" version`. Changing the version line to 3.1.0 gave "valid! ... don't have governance issues". Negative test (`action: listen`): 2 errors, `"action" property must be equal to one of the allowed values: "send", "receive"`. AsyncAPI has no Socket.IO protocol value in the file I wrote; I used `wss` plus `pathname: /socket.io/` and said so in the description (the spec text on `protocol` was not fetched; inferred, unverified). The CLI printed an analytics notice and "Skipping submitting anonymous metrics due to the following error: AbortError", so it tried to send metrics on first run (later runs used `ASYNCAPI_METRICS=false`; whether that variable is honoured was not verified).
- Webhook: the `webhooks.quakeAlert.post` in the spec-first OpenAPI 3.1 file (Standard Webhooks headers `webhook-id`, `webhook-timestamp`, `webhook-signature`, body `AlertEvent`). Spectral: 0 errors, 0 warnings. Negative test (unknown key, missing `description`): 3 `oas3-schema` errors at `webhooks.quakeAlert.post`, so Spectral does validate the `webhooks` block. oapi-codegen generated a header-parameter struct for it; `openapi-typescript` emitted `export interface webhooks`. I did not test `webhooks` in the code-first tools.

### 3.5 Agent-readability trial

Two fresh Sonnet agents (effort low, one Read call each, no other tools), each given only one file and asked for a TS `fetch` call to POST /me/areas with auth. Chosen by lowest raw Spectral count with 3.1: spec-first YAML (0) and the NestJS JSON (8, lowest of the code-first). Prompt, code and run: `apidocs/agentread/`, `results/agentread-run.txt`.

| Check | Spec-first YAML | NestJS JSON |
|---|---|---|
| Method, path `/me/areas` | correct | correct |
| `Authorization: Bearer <token>` | correct | correct |
| `Content-Type: application/json`, body fields and types | correct (5 fields, numbers/string) | correct |
| Base URL from `servers[0]` | correct | correct |
| Typed handling of 201/400/401 | yes, from the spec's response schemas | yes |
| Run against the real server (`node` strips types) | 201 with `{"id":1,...}` for token `demo`, 401 for a bad token | 201 for `demo`, 401 for a bad token |

Both were correct on first try. n=1 per option, one cheap model, one task: this cannot separate the two. The Nest file had two traps (optional `minMag` marked required string; empty response descriptions) that this task did not touch. Limit: the agents read the file from a path I set, not pasted into the prompt.

### 3.6 llms.txt

llmstxt.org (v2.1, modified 2026-11-28): "We propose adding a `/llms.txt` markdown file to websites to provide LLM-friendly content." and "llms.txt files are used most heavily for software documentation, where coding agents follow them to find API references and tutorials." It is an index of links with clean `.md` pages for a website's documentation, not an API description. For react-nestjs-boilerplate it helps an agent find the OpenAPI, AsyncAPI and MCP docs if the docs are published as a site; the OpenAPI file already carries the contract. Relevance for an API that has only a repo and a committed spec: low; I did not test whether any agent uses it.

## 4. Repo health (from `docs/research/repo-health.md`, not remeasured)

| Repo | Issue first resp. (h, median/p90) | PR closure ratio | Releases in window | Latest release | Scorecard |
|---|---|---|---|---|---|
| modelcontextprotocol/typescript-sdk | 9.8 / 130.7 | 0.75 | 141 | 2026-12-17 | not scanned |
| modelcontextprotocol/go-sdk | 14.3 / 119 | 0.92 | 22 | 2026-12-07 | 9.4 |
| mark3labs/mcp-go | 59.7 / 310.5 | 0.93 | 36 | 2026-12-16 | not scanned |
| nestjs/swagger | 28.2 / 631.4 | 1 | 26 | 2026-11-26 | 5.2 |
| honojs/middleware (zod-openapi lives here) | 31.7 / 430 | 0.92 | 131 | 2026-12-17 | not scanned |
| fastify/fastify | 11.7 / 187.1 | 0.79 | 35 | 2026-12-18 | 8.4 |
| danielgtaylor/huma | 27.1 / 2870.6 | 0.87 | 12 | 2026-11-17 | 4.8 |
| swaggo/swag | 299.9 / 1296.7 | 0.35 | 2 | 2026-09-13 | 4.6 |
| oapi-codegen/oapi-codegen | 28.4 / 480.8 | 1.29 | 8 | 2026-11-21 | 8 |
| stoplightio/spectral | 569 / 5397.1 | 0.95 | 5 | 2026-11-06 | 5 |
| openapi-ts/openapi-typescript | 373.8 / 2216 | 0.93 | 9 | 2026-02-11 | not scanned |

swaggo/swag has 417 open issues, 12 commits in the window, and its stable v1 emits only Swagger 2.0 (v2 is at rc6). openapi-typescript's latest release is 2026-02-11.

## 5. Data favors

- MCP SDK, schema and validation: "Data favors the TS SDK because it was the only one that rejected `lat=200` itself (isError with the zod message) and took 77 lines against 157 and 158; Go SDK and mcp-go accepted or needed hand checks."
- MCP SDK, HTTP auth: "Data favors the two official SDKs over mcp-go because both ship a bearer gate with scopes and a 401 challenge; I found none in mcp-go v1.10.0 and wrote a manual check."
- MCP, transports: "No difference found" on Inspector results: all three passed 5/5 on stdio, HTTP, and HTTP with token.
- MCP, spec era: "Mixed": the Go SDK v1.9.1 `server/discover` did not list 2026-07-28; TS and mcp-go did.
- OpenAPI 3.1: "Data favors every option except swaggo v1.16.6, which emits Swagger 2.0; swaggo v2.0.0-rc6 emits 3.1 but is a release candidate."
- Spectral default ruleset: "No difference found" once metadata is added (all 0/0); raw, the spec-first file scored 0/0 against 8 to 12 warnings for the code-first ones (huma and swaggo 9, Nest 8, Hono and Fastify 12), because code-first needs operationId, description, servers, contact and tag text added in code.
- Drift check: "No difference found": all 7 fail on a changed field and pass after revert. Spec-first adds a compile-time failure in Go (`unknown field Place`) and TS (`TS2353`).
- Agent readability: "No difference found": both files gave a correct call on the first try (n=1 each).

## 6. Open questions and limits

- Inspector 2.20.0 CLI cannot use a static bearer without `--header`; OAuth flow with a real authorization server was not tested for any SDK. No SDK was tested against the Origin-header MUST.
- TS v1 SDK (`@modelcontextprotocol/sdk` 1.32.3, still npm `latest`) was not built; only v2.
- mcp-go: input bounds in the schema are not enforced (observed once). I did not look for an opt-in validation switch (a file `input_validation.go` exists in `server/`).
- Go SDK tag limit: whether bounds can be added another way (schema override on `mcp.Tool.InputSchema`) was not tried.
- Code-first tools were tested with plain JS/TS handlers; zod-openapi's typed handler check (compile error when a handler returns the wrong shape) was not tested because the Hono spike is `.mjs`.
- Webhooks and AsyncAPI were not generated from code; only hand-written. Nothing here generates AsyncAPI from the Socket.IO server code.
- swaggo `required` handling, huma 422 behaviour and oapi-codegen `float32` depend on my tag choices and could be tuned.
- Spectral "default ruleset" means `spectral:oas`; no custom rules. n for the agent trial is 2 runs total.
