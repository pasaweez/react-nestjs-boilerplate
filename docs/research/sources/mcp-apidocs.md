# Sources: MCP servers and API docs as code

Fetch date for every entry: 2026-12-19. Spec and SDK files were read as raw files with `gh api -H "Accept: application/vnd.github.raw"` (modelcontextprotocol.io pages are built from these files); Go SDK and mcp-go text comes from the module cache copy of the exact version used; llmstxt.org from `https://llmstxt.org/index.md`.

## MCP specification 2026-07-28 (latest dated revision in the spec repo)

- Version list: the folder `docs/specification/` of `modelcontextprotocol/modelcontextprotocol` holds `2024-11-05`, `2025-03-26`, `2025-06-18`, `2025-11-25`, `2026-07-28`, `draft`.
  URL: https://github.com/modelcontextprotocol/modelcontextprotocol/tree/main/docs/specification (via `gh api`). Used for: "latest revision is 2026-07-28".
- Key Changes (changelog.mdx), "Major changes" 1: "Remove protocol-level sessions and the `Mcp-Session-Id` header from the Streamable HTTP transport."
  Same section, 2: "Make MCP stateless: remove the `initialize`/`notifications/initialized` handshake."
  Same section, 3: "Add `server/discover`: servers MUST implement this RPC to advertise their supported protocol versions, capabilities, and identity."
  Same section, 9: "Remove SSE stream resumability and message redelivery (the `Last-Event-ID` header and SSE event IDs) from the Streamable HTTP transport."
  URL: https://modelcontextprotocol.io/specification/2026-07-28/changelog. Used for: what changed from 2025-11-25, why the SDKs serve two eras.
- Transports overview: "1. [stdio](/specification/2026-07-28/basic/transports/stdio): newline-delimited messages over the standard streams of a client-launched subprocess." and "2. [Streamable HTTP](/specification/2026-07-28/basic/transports/streamable-http): each message is an HTTP POST to a single MCP endpoint; replies arrive as a JSON object or a request-scoped SSE stream."
  URL: https://modelcontextprotocol.io/specification/2026-07-28/basic/transports. Used for: the two transports under test.
- stdio: "The server **MUST NOT** write anything to its `stdout` that is not a valid MCP" (message). Section: Messages. URL: https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio.
- Streamable HTTP, section "Security & Endpoint": "Servers **MUST** validate the `Origin` header on all incoming connections to prevent DNS rebinding attacks." and "Servers **SHOULD** implement proper authentication for all connections."
  Section "Sending Messages": "The client **MUST** include an `Accept` header listing both `application/json` and `text/event-stream` as supported content types."
  URL: https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http. Used for: Origin check requirement, Accept header, auth baseline.
- Authorization, "Protocol Requirements": "Authorization is **OPTIONAL** for MCP implementations." and "Implementations using an STDIO transport **SHOULD NOT** follow this specification, and instead retrieve credentials from the environment."
  "Overview" 4: "MCP servers **MUST** implement OAuth 2.0 Protected Resource Metadata ([RFC9728](https://datatracker.ietf.org/doc/html/rfc9728))."
  "Token Handling": "MCP servers **MUST** validate that access tokens were issued specifically for them as the intended audience," and "Invalid or expired tokens **MUST** receive an HTTP 401".
  "Access Token Usage": "Access tokens **MUST NOT** be included in the URI query string".
  URL: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization. Used for: what an HTTP auth implementation has to offer.
- Tools: "Each tool is uniquely identified by a name and includes metadata describing its schema." and "`outputSchema`: Optional JSON Schema defining expected output structure". URL: https://modelcontextprotocol.io/specification/2026-07-28/server/tools.
- Resources: the spec defines `resources/templates/list` for URI templates (method name in the Resource Templates section). URL: https://modelcontextprotocol.io/specification/2026-07-28/server/resources.

## MCP SDKs

- TypeScript SDK README (main branch): "**This is the `main` branch: v2 of the SDK** (`@modelcontextprotocol/server`, `@modelcontextprotocol/client`), the stable release line, implementing the [2026-07-28 MCP spec]". Also: "**v1.x** (`@modelcontextprotocol/sdk`) lives on the [`v1.x` branch] and continues to receive bug fixes and security updates for at least six months after the v2 release (2026-07-27)." Also: "Tool and prompt schemas use [Standard Schema](https://standardschema.dev/) — bring Zod v4, Valibot, ArkType, or any compatible library."
  URL: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md. Used for: v1 vs v2 package choice; schema declaration.
- TS SDK docs `docs/serving/http.md`: "The handler trusts its caller: it validates no `Host` header, no `Origin` header, and no token. Mount those checks in front of it". And "The factory runs once per HTTP request: a fresh instance serves every request, and the handler holds nothing between requests."
  URL: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/http.md. Used for: auth and Origin checks are the caller's job in TS SDK.
- TS SDK docs `docs/serving/authorization.md`: "Your MCP server is an OAuth **resource server**: it verifies access tokens that an authorization server issued, and it never issues them." and "A request with a missing, malformed, or expired token gets `401` with the OAuth error code `invalid_token`. A valid token missing one of `requiredScopes` gets `403` with `insufficient_scope`."
  URL: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/authorization.md. Used for: HTTP auth offer.
- TS SDK docs `docs/protocol-versions.md`: "By default the handler also serves 2025-era traffic per request (`legacy: 'stateless'`); pass `legacy: 'reject'` to refuse it."
  URL: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/protocol-versions.md.
- Go SDK v1.9.1 source `mcp/streamable.go`, `StreamableHTTPOptions.DisableLocalhostProtection`: "By default, requests arriving via a localhost address (127.0.0.1, [::1]) that have a non-localhost Host header are rejected with 403 Forbidden." Same file, `Stateless`: "This mode aligns with the sessionless direction of the MCP spec; see [SEP-2567]."
  Source `auth/auth.go`: "type TokenVerifier func(ctx context.Context, token string, req *http.Request) (*TokenInfo, error)" and option `AllowMissingExpiration`: "Default false preserves the existing strict behaviour (every TokenInfo must carry an Expiration)."
  Source `mcp/server.go` line 628: `func AddTool[In, Out any](s *Server, t *Tool, h ToolHandlerFor[In, Out])`.
  Path: `$GOMODCACHE/github.com/modelcontextprotocol/go-sdk@v1.9.1`. Used for: Go SDK auth and schema facts.
- Go SDK release v1.9.1 (2026-12-07): "This patch release fixes a `v1.9.0` regression where JSON integer tool arguments written in fractional or scientific notation (such as `3.0` or `1e2`) failed to unmarshal into Go integer struct fields."
  URL: https://github.com/modelcontextprotocol/go-sdk/releases/tag/v1.9.1.
- mark3labs/mcp-go v1.10.0 source: `mcp/version.go` line 38: `const LATEST_PROTOCOL_VERSION = ProtocolVersion20260728`; `server/protected_resource.go`: "WellKnownProtectedResourcePath is the base well-known URL path for OAuth 2.0 Protected Resource Metadata as defined in RFC 9728."; `server/http_localhost.go`: "a request that arrives on a loopback connection must also carry a loopback Host header, otherwise a malicious website could rebind its own domain to 127.0.0.1". No bearer-token middleware found in `server/` (file list checked; grep for `RequireBearer` and `AuthMiddleware` returned nothing).
  Path: `$GOMODCACHE/github.com/mark3labs/mcp-go@v1.10.0`.
- MCP Inspector 2.20.0 `mcp-inspector --cli --help` (run locally): option text "--transport <type>  Transport type (sse, http, or stdio). Auto-detected from URL: /mcp → http, /sse → sse, commands → stdio" and "--header <headers...>  HTTP headers as "HeaderName: Value" pairs (for HTTP/SSE transports)". Error text when a server asks for OAuth without a TTY: "Interactive OAuth requires a TTY on stdin or stderr (or MCP_AUTO_OPEN_ENABLED=true). For CI/non-interactive runs use --stored-auth-only."

## API docs as code

- swaggo/swag README (v1.16.6 and v2.0.0-rc6): "1. After using `swag init` to generate Swagger 2.0 docs"; v2 section "## Open API V3.1.0+": "The following annotations are only available if you set the -v3.1 flag in the CLI." CLI flag text `cmd/swag/main.go` at v2.0.0-rc6: "Generate OpenAPI V3.1 spec". Release v2.0.0-rc6 published 2026-09-13.
  URL: https://github.com/swaggo/swag/blob/v2.0.0-rc6/README.md.
- oapi-codegen README: "supporting as much of OpenAPI 3.0 and 3.1 as is possible, alongside Go's type system" and "OpenAPI 3.1 support includes [webhooks] and version-aware handling of 3.1 idioms". URL: https://github.com/oapi-codegen/oapi-codegen/blob/main/README.md.
- Nest docs: "that generates such a specification from decorators in your code." (already quoted in `docs/research/sources/framework.md`, openapi entry.)
- llms.txt proposal v2.1 (Jeremy Howard, modified 2026-11-28), "Proposal": "We propose adding a `/llms.txt` markdown file to websites to provide LLM-friendly content." and "Agents are expected to view or search `llms.txt` to find the information they need, then follow the relevant links." and "llms.txt files are used most heavily for software documentation, where coding agents follow them to find API references and tutorials." Also: "pages with information that agents might need provide a clean markdown version of those pages at the same URL as the original page, either with `.md` appended".
  URL: https://llmstxt.org/ (read as /index.md). Used for: is llms.txt relevant.
- Spectral CLI 6.17.1: ruleset `extends: ["spectral:oas"]` (the built-in OpenAPI ruleset; used as "default ruleset"). Rule names and messages come from its own output, saved in `spikes/mcp-apidocs/apidocs/results/`.
- AsyncAPI CLI 6.3.1 `validate`: output "File asyncapi/asyncapi.yaml is valid but has (itself and/or referenced documents) governance issues." and the info rule "asyncapi-latest-version  The latest version of AsyncAPi is not used. It is recommended update to the "3.1.0" version." Error for a wrong `action`: ""action" property must be equal to one of the allowed values: "send", "receive"".
- Package versions on the npm registry and Go module proxy, checked 2026-12-19: @modelcontextprotocol/sdk 1.32.3 (dist-tag latest), @modelcontextprotocol/server 2.6.0, @modelcontextprotocol/node 2.1.3, @modelcontextprotocol/inspector 2.20.0, @nestjs/swagger 12.1.3, hono 5.0.3, @hono/zod-openapi 1.6.4, fastify 5.12.10, @fastify/swagger 9.10.0, zod 4.6.7, @stoplight/spectral-cli 6.17.1, @asyncapi/cli 6.3.1, openapi-typescript 7.13.0, openapi-fetch 0.17.0; go-sdk v1.9.1, mcp-go v1.10.0, huma v2.41.0, swag v1.16.6 and v2.0.0-rc6, oapi-codegen v2.9.0, modernc.org/sqlite v1.64.0.
