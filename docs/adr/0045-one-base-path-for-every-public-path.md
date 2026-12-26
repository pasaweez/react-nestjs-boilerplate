---
status: accepted
date: 2026-12-26
decision-makers: owner
---

# 0045. One `BASE_PATH` in front of every public path

## Context and Problem Statement

Several products could not share one domain. `web`, `api` and Socket.IO each expected to own the root of an origin. A path in `API_URL` or `WEB_URL` was cut away with no error. How does a product get its own paths on a shared domain?

## Decision Drivers

* Two products on one domain must not overwrite each other's paths or cookies
* The development servers, compose and a reverse proxy serve the same paths
* The committed API documents are the same for every deployment

## Considered Options

* One subdomain for each product
* Fixed paths with no base path (`/app`, `/api`)
* A proxy that removes the prefix before the app
* One `BASE_PATH` setting that every app knows

## Decision Outcome

Chosen option: "One `BASE_PATH` setting". With `B` as its value:

| Path | Goes to |
|---|---|
| `B/app` | `web` |
| `B/api/v1/*`, `B/api/v1/public/*` | `api` |
| `B/api/auth/*`, `B/api/docs` | `api` |
| `B/socket.io` | `api`, Socket.IO |
| `B/mcp` | `mcp` |
| `/.well-known/oauth-authorization-serverB/api/auth` | `api` ([RFC 8414, section 3](https://www.rfc-editor.org/rfc/rfc8414#section-3)) |
| `/.well-known/oauth-protected-resourceB/mcp` | `mcp` |

* `B` is empty, or matches `^(/[a-z0-9-]+)+$`. Anything else stops api, mcp and the web build.
* `/internal/*`, `/health` and `events` do not move. They are not public paths.
* `API_URL`, `WEB_URL` and `MCP_URL` are origins. A path in one of them stops the start.
* The cookie prefix of Better Auth is made from `B` (`/a/b` gives `a_b`). With an empty `B` it stays `better-auth`, so sessions stay.
* `web` takes `BASE_PATH` at build time, as Vite writes it into the files.
* `openapi.json` and `asyncapi.yaml` never contain `B`. The web client adds it.

### Consequences

* Good, because one domain and one certificate can serve several products
* Bad, because it breaks existing copies: see [Upgrade](../DEPLOYMENT.md#upgrade-from-040)
* Bad, because products on one origin are not isolated by the browser. A script in one can call the API of another with the user's cookie
* Bad, because a new `B` needs a new web build. Nothing warns: the old page gets 404
* Bad, because a new `B` changes the MCP resource. An MCP client made before gets `invalid_target`, and the seed script returns the old client for the same name. Use a new name
* Bad, because a new `B` changes the OIDC callback, which you register again at the provider, and every user signs in again
* Bad, because `openapi.json` has no `B`, so the API reference gets it through Scalar's `servers` option. "Try it" then sends `/health` to `B/health` too, which is 404
* Bad, because `openapi.json` names the cookie `better-auth.session_token`, also when `B` changes it
* Bad, because products on one host share the passkey `rpID` (a browser can offer the passkey of another one) and the saved language (`localStorage.locale`)
* Bad, because `BASE_PATH=/better-auth` gives the default cookie prefix, so it collides with a product that has an empty `B`
* Bad, because `mcp` still answers on the bare `/.well-known/oauth-protected-resource`. On a shared domain do not route it
* Bad, because through the Vite server the MCP metadata still names `MCP_URL`. An MCP client on port 5173 can refuse it, unless all URLs are one origin

### Confirmation

`apps/api/src/auth/base-path.test.ts`, `boundary.test.ts`, `scripts/test/cross/mcp-auth.test.ts`, `apps/web/src/dev-proxy.test.ts`, and `pnpm test:e2e:base-path` against compose. Two products on one origin at the same time is not tested yet: only their cookie names are.

## Pros and Cons of the Options

### One subdomain for each product

* Good, because little changes here, and the browser keeps products apart
* Bad, because each product needs its own DNS name and certificate

### Fixed paths with no base path

* Good, because the paths are shorter
* Bad, because two products on one domain collide

### A proxy that removes the prefix

* Bad, because cookies, redirects and OAuth URLs still need the full path, so the apps must know it anyway

## More Information

[Umami](https://github.com/umami-software/umami/blob/master/next.config.ts) uses the name `BASE_PATH`, and Next.js calls it [`basePath`](https://nextjs.org/docs/app/api-reference/config/next-config-js/basePath). [Langfuse](https://github.com/langfuse/langfuse-docs/blob/main/content/self-hosting/configuration/custom-base-path.mdx) also needs a new build.

2026-12-26, amended ([ADR-0046](0046-an-nginx-gateway-is-the-way-in-to-the-compose-stack.md)): two products on one origin are now tested, behind one front proxy, in `apps/web/e2e/examples/base-path.spec.ts`.
