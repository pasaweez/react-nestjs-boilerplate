# Deployment

`compose.yaml` runs the whole stack on one machine. Its `gateway` service is the way in, on `127.0.0.1:8080` (`GATEWAY_PORT`). `.env.example` holds public secrets, and the mock sign-in provider lets anyone sign in as anyone.

## Before you deploy

1. Replace every secret.
2. Use your own OIDC provider.
3. Remove the `oidc` service from `compose.yaml`, and its line in `depends_on` of `api`.
4. Set `PUBLIC_URL` to your public origin, such as `https://example.com`. A path in it stops the start.
5. Put a reverse proxy in front of the gateway and serve over HTTPS. See [Reverse proxy](#reverse-proxy).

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

The gateway sends these paths on, and `/` to `web`. It answers 404 to every other path, so `/internal/`, `/health` and `events` stay private. Without compose, do not make them public.

## Web and api addresses

- The build writes `BASE_PATH` into the web files. Run `docker compose build` after you change it. With `compose.images.yaml`, setting `BASE_PATH` breaks the web app.
- In compose and in release images, the web app calls the api on the origin of the page. So a `web` image built from these files works on any origin with an empty `BASE_PATH`. The 0.4.0 `web` image calls `http://localhost:3000`: use it only with the files of 0.4.0. For your own release images, see [Releasing](RELEASING.md#in-your-own-copy).
- Web and api must be on the same site, because the session cookie is `SameSite=Lax`.

## Several products on one domain

Give each product its own `BASE_PATH`, such as `/shop`. One proxy sends the paths of each product to the gateway of that product. In nginx, one location such as `location ~ ^(/\.well-known/oauth-[a-z-]+)?/shop(/|$)` covers all of them.

> **Warning:** The browser does not keep products on one origin apart. A script injected into one product can call the API of another with the user's cookie. Put only products you trust the same on one domain, or give each its own subdomain.

- Do not use `/better-auth` as a `BASE_PATH`.
- Do not send the bare `/.well-known/oauth-protected-resource` to any product.
- Products on one host share the passkey `rpID` and the saved language.

## Reverse proxy

Your proxy forwards to the gateway. This nginx example is for one product. Add your `listen`, `server_name` and TLS lines, and use your `GATEWAY_PORT`.

```nginx
map $http_upgrade $connection_upgrade {
  default upgrade;
  '' '';
}
server {
  proxy_http_version 1.1;
  proxy_set_header Host $http_host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection $connection_upgrade;
  proxy_buffering off;
  # For the attachments example. The default of nginx is 1 MB.
  client_max_body_size 6m;
  location / {
    proxy_pass http://127.0.0.1:8080;
  }
}
```

Rules for your proxy:

- **Keep the path.** Do not remove `B`. In nginx, give `proxy_pass` no URI part.
- **In front of mcp.** Keep the original `Host` header. In nginx, use `proxy_set_header Host $http_host;`. mcp answers 403 when `Host` differs from the host of `PUBLIC_URL` (without compose, of `MCP_URL`).
- **In front of api.** Pass WebSocket upgrades on `B/socket.io/` and keep the `Origin` header. Without them the tasks page works, but shows changes from other tabs only after a reload.
- **Body size.** With the attachments example, allow a body of 6 MB. With a lower limit, a smaller file is refused and the page says that it is over 5 MB.
- **Rate limits.** With compose, set `GATEWAY_TRUSTED_PROXY`, as below. Without compose, set `TRUST_PROXY` to the address of the proxy. Without it, all clients share one count. `.env.example` has the format.

### The client address

The gateway must know the address that your proxy connects from. For a proxy on the same machine, that is the gateway address of the compose network, not `127.0.0.1`.

1. Start the stack: `docker compose up --wait`.
2. Read the address. The network is `<project>_default`:

   ```sh
   docker network inspect react-nestjs-boilerplate_default --format '{{(index .IPAM.Config 0).Gateway}}'
   ```

3. Set `GATEWAY_TRUSTED_PROXY` in `.env` to that one address, and run `docker compose up --wait` again.

- Trust one address, not a range: any client inside the range can forge its address.
- One proxy in front of the gateway is supported, not a chain. The gateway reads only the last address of `X-Forwarded-For`.
- The address can change after `docker compose down`. Then all clients share one rate limit count, and nothing warns. Check it again.
- This was seen on Docker Desktop and on Docker Engine inside a container, not on a bare Linux host.

### Limits of the gateway

- It refuses a request body over 1 MB with 413. On `B/api/` the limit is 6 MB, for the [attachments](SPEC.md#e8-attachments) example: `api` itself still refuses JSON over 1 MB and a file over 5 MB. When you raise a limit of `api`, raise it in `gateway/default.conf.template` and in your proxy too.
- It refuses a URL over 8 KB with 414, and a header line over 8 KB, such as a big cookie, with 400.
- It reads the template only at start. After a change, run `docker compose up --wait --force-recreate gateway`.
- Its log has no line for a 502, because that line would hold the full URL. Look at `docker compose ps` and the log of the service.
- `api` trusts `X-Forwarded-For` from the private address ranges only. When your Docker networks use other addresses, all clients share one count. Change `TRUST_PROXY` in `compose.yaml`.

## Backup of attachments

With the attachments example, `api` has files beside its SQLite database, both on the `api-data` volume (`/data`). Back them up together: stop `api`, copy `/data` as a whole, and restore it as a whole. A database without its files lists files that answer 404.

Keep the owner of the files: in the container they belong to `node` (uid 1000). `docker cp` changes it, and `api` then starts but answers 500. After such a restore, run `docker compose run --rm --no-deps --user root api chown -R node:node /data` before you start `api`.

## A second copy on one machine

In the `.env` of the second copy, set:

| Setting | Why | Example |
|---|---|---|
| `COMPOSE_PROJECT_NAME` | `compose.yaml` has a fixed name. Without this, the second copy replaces the containers of the first and uses its data. It also names the images. | `copy2` |
| `GATEWAY_PORT` | The port of the gateway | `8081` |
| `OIDC_PORT` | The port of the mock provider | `9091` |
| `OIDC_ISSUER` | `.env.example` sets it, so it does not follow `OIDC_PORT` | `http://oidc.localhost:9091/default` |

Set `PUBLIC_URL` too when the copy is behind a proxy. To use both copies in one browser on `localhost`, give one another `BASE_PATH`: browsers share cookies between ports.

## One origin in development

Start each app with its own `dev` script, such as `pnpm --filter @repo/web dev`. The Vite server sends the paths above on to the local `api` and `mcp`. To use one origin, set `API_URL`, `WEB_URL`, `MCP_URL` and `VITE_API_URL` to `http://localhost:5173`, and `API_INTERNAL_URL` to `http://localhost:3000`. Without the last one, mcp asks the Vite server for `/internal/*`, which it does not send on.

## External MongoDB

`compose.external-mongo.yaml` gives `events` and `worker` your MongoDB replica set and starts no `mongo` container. It needs Docker Compose 2.24 or later.

1. Set both lines in `.env`. The override comes after `compose.yaml`: in the other order it does nothing.

   ```sh
   COMPOSE_FILE=compose.yaml:compose.external-mongo.yaml
   MONGO_URL='mongodb+srv://user:password@cluster0.example.net/shop_events'
   ```

2. Start: `docker compose up --wait`. When it does not end, read `docker compose logs events`: the cause is there. In a script, add `--wait-timeout 180`.

With published images, set `VERSION` and use `COMPOSE_FILE=compose.yaml:compose.images.yaml:compose.external-mongo.yaml`. A release that has no `compose.external-mongo.yaml` needs the file from a newer checkout.

> **Warning:** Keep `COMPOSE_FILE` in `.env`. An `up` without the override moves `events` and `worker` back to a bundled `mongo`, with no message: the webhook endpoints are gone, and events of that time are not delivered. An `-f` on the command line replaces `COMPOSE_FILE`.

> **Warning:** `events` runs `prisma db push` on that database at every start. Never point it at a database with other data.

The URL:

- The cluster must be a replica set, also with one node.
- Each product needs its own database name in the path, such as `/shop_events`. With the same name, products send and delete the deliveries of each other, and nothing warns.
- Keep the single quotes: without them, compose changes a password with `$`. Percent-encode special characters: `p@ss` is `p%40ss`.
- A `mongodb://` URL with a user of the `admin` database needs `authSource=admin`.
- Containers must reach every member address in the replica set config. For one node, `directConnection=true` skips that. `127.0.0.1` is the container itself.
- For a private CA, mount its file in `events` and `worker`, and add `tlsCAFile=<path>` to the URL. The certificates of the image are not used.

### Move a running stack to the cluster

The new database starts empty. To take the endpoints and deliveries with you, do this before you change `.env`:

1. Stop the services that write: `docker compose stop api events worker`.
2. Copy. Here the URL has **no database name**: with one, `mongorestore` copies nothing and still ends well. Check that the last line does not say `0 document(s) restored`.

   ```sh
   docker compose exec -T mongo mongodump --db events --archive > events.archive
   docker compose exec -T mongo mongorestore --uri 'mongodb+srv://user:password@cluster0.example.net/' \
     --archive --nsFrom 'events.*' --nsTo 'shop_events.*' < events.archive
   ```

3. Set `.env` as above, and run `docker compose up --wait --remove-orphans` once. This removes the old `mongo` container. Its volumes stay, and `down --volumes` with the override does not remove them.

To move back, copy in the other direction first: the old volume has only the old data.

## Upgrade from 0.4.0

1. With compose, `API_URL`, `WEB_URL`, `MCP_URL`, `VITE_API_URL` and `TRUST_PROXY` in `.env` are now ignored. Set `PUBLIC_URL`, with no path, in place of the URLs. Behind a proxy, set [`GATEWAY_TRUSTED_PROXY`](#the-client-address) in place of `TRUST_PROXY`.
2. Without compose, remove the path from `MCP_URL`, `API_URL`, `WEB_URL`, `VITE_API_URL`, `EVENTS_URL` and `API_INTERNAL_URL`. A path in one stops the service or the web build, with the name of the setting. Also set `ATTACHMENTS_DIR` of `api` to a folder on its volume, for example `/data/attachments`: the default is not writable in the image, and `api` stops.
3. Ports 5173, 3000 and 3001 are closed. Point your proxy and your clients at the gateway port, 8080 by default.
4. Build and start: `docker compose up --wait --build`.
5. The `server` image is replaced by three: `-api`, `-events` (also for the worker) and `-mcp`. Compose uses them already. Without compose, change the image names. The working folders and commands are the same.
6. Move callers of `/v1` and `/docs` to `/api/v1` and `/api/docs`. `/api/auth` and `/socket.io` stay while `BASE_PATH` is empty. mcp is now always at `/mcp`.
7. Pages are now under `/app`. Old links such as `/settings/security` are 404. Only `/` redirects.
8. When your public origin or `BASE_PATH` changes:
   - Register the new OIDC callback, `<PUBLIC_URL>B/api/auth/callback/oidc`, at the provider. Without compose, use `API_URL`.
   - Users sign in again when the host name or `BASE_PATH` changes.
   - The passkey origin follows `PUBLIC_URL`. When the host name changes, users register their passkeys again.
   - Create MCP clients again, with a new name. The seed script returns the old client for an old name.
