# Deployment

`compose.yaml` runs the whole stack on one machine. `.env.example` holds public secrets, and the mock sign-in provider lets anyone sign in as anyone.

## Before you deploy

1. Replace every secret.
2. Use your own OIDC provider.
3. Remove the `oidc` service from `compose.yaml`, and its line in `depends_on` of `api`.
4. Set `API_URL`, `WEB_URL`, `MCP_URL` and `VITE_API_URL` to your public addresses.
5. Serve over HTTPS.

## Web and api addresses

- The build writes `VITE_API_URL` into the web files. Run `docker compose build` after you change it. The published `web` image works only with an api on `http://localhost:3000`. For your own release images, see [Releasing](RELEASING.md#in-your-own-copy).
- Web and api must be on the same site, because the session cookie is `SameSite=Lax`.

## Reverse proxy

- **In front of mcp.** Keep the original `Host` header. In nginx, use `proxy_set_header Host $http_host;`. mcp answers 403 when `Host` differs from the host of `MCP_URL`.
- **In front of api.** Pass WebSocket upgrades on `/socket.io/` and keep the `Origin` header. Without them the tasks page works, but shows changes from other tabs only after a reload.
- **Rate limits.** Set `TRUST_PROXY` to the address of the proxy. Without it, all clients share one count. `.env.example` has the format.
