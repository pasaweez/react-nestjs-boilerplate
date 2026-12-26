# Deployment

`compose.yaml` runs the whole stack on one machine. `.env.example` holds public secrets, and the mock sign-in provider lets anyone sign in as anyone.

## Before you deploy

1. Replace every secret.
2. Use your own OIDC provider.
3. Remove the `oidc` service from `compose.yaml`, and its line in `depends_on` of `api`.
4. Set `API_URL`, `WEB_URL`, `MCP_URL` and `VITE_API_URL` to your public origins, such as `https://example.com`. A path in one of them stops the start.
5. Serve over HTTPS.

## Public paths

`B` is the value of `BASE_PATH`. It is empty by default.

| Path | Service |
|---|---|
| `B/app` | `web` |
| `B/api/` | `api` |
| `B/socket.io/` | `api` |
| `B/mcp` | `mcp` |
| `/.well-known/oauth-authorization-serverB/api/auth` | `api` |
| `/.well-known/oauth-protected-resourceB/mcp` | `mcp` |

Do not make `/internal/`, `/health` or `events` public.

## Web and api addresses

- The build writes `VITE_API_URL` and `BASE_PATH` into the web files. Run `docker compose build` after you change one. The published `web` image works only with an api on `http://localhost:3000` and an empty `BASE_PATH`. With `compose.images.yaml`, setting `BASE_PATH` breaks the web app. For your own release images, see [Releasing](RELEASING.md#in-your-own-copy).
- Web and api must be on the same site, because the session cookie is `SameSite=Lax`.

## Several products on one domain

Give each product its own `BASE_PATH`, such as `/shop`. One proxy sends the paths above to the services of that product.

> [!WARNING]
> The browser does not keep products on one origin apart. A script injected into one product can call the API of another with the user's cookie. Put only products you trust the same on one domain, or give each its own subdomain.

- Do not use `/better-auth` as a `BASE_PATH`.
- Do not send the bare `/.well-known/oauth-protected-resource` to any product.
- Products on one host share the passkey `rpID` and the saved language.

## Reverse proxy

- **Keep the path.** Do not remove `B`. In nginx, give `proxy_pass` no URI part.
- **In front of mcp.** Keep the original `Host` header. In nginx, use `proxy_set_header Host $http_host;`. mcp answers 403 when `Host` differs from the host of `MCP_URL`.
- **In front of api.** Pass WebSocket upgrades on `B/socket.io/` and keep the `Origin` header. Without them the tasks page works, but shows changes from other tabs only after a reload.
- **Rate limits.** Set `TRUST_PROXY` to the address of the proxy. Without it, all clients share one count. `.env.example` has the format.

## One origin in development

Start each app with its own `dev` script, such as `pnpm --filter @repo/web dev`. The Vite server sends the paths above on to the local `api` and `mcp`. To use one origin, set `API_URL`, `WEB_URL`, `MCP_URL` and `VITE_API_URL` to `http://localhost:5173`, and `API_INTERNAL_URL` to `http://localhost:3000`. Without the last one, mcp asks the Vite server for `/internal/*`, which it does not send on.

## Upgrade from 0.4.0

1. Remove the path from `MCP_URL`, `API_URL`, `WEB_URL`, `VITE_API_URL`, `EVENTS_URL` and `API_INTERNAL_URL`. A path in one stops the service or the web build, with the name of the setting. mcp is now always at `/mcp`.
2. Move callers of `/v1` and `/docs` to `/api/v1` and `/api/docs`. `/api/auth` and `/socket.io` stay while `BASE_PATH` is empty.
3. Pages are now under `/app`. Old links such as `/settings/security` are 404. Only `/` redirects.
4. When you set `BASE_PATH`:
   - Build `web` again.
   - Register the new OIDC callback, `<API_URL>B/api/auth/callback/oidc`, at the provider.
   - Users sign in again.
   - Create MCP clients again, with a new name. The seed script returns the old client for an old name.
