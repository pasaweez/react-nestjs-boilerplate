# react-nestjs-boilerplate

NestJS + React boilerplate. Prisma (SQLite, MongoDB), Better Auth with 2FA and passkeys, BullMQ, webhooks, MCP server, Turborepo, Docker.

Domain-agnostic: the examples use one small `tasks` resource and stay apart from the core, so you can delete them (see [Remove the examples](#remove-the-examples)).

Status: the core (auth, webhooks, MCP, API docs, compose) is built. Of the examples, `tasks`, its due-date reminders (a timed job), its webhooks, its MCP tools and its live updates (Socket.IO) and the public holiday hint (external API, cache, rate limit) are built, for one api process. Inbound webhooks are designed but not built (`spikes/example-need/`).

## Run

Needs Docker with Compose.

```sh
cp .env.example .env
docker compose up --wait
```

| URL                        | What          |
| -------------------------- | ------------- |
| http://localhost:5173      | Web app       |
| http://localhost:3000/docs | API reference |
| http://localhost:3001/mcp  | MCP server    |

"Sign in with OIDC" goes to a mock provider. On its page, enter any user name, and claims such as `{"email": "you@example.test", "email_verified": true, "name": "You"}`.

- **This stack is for one machine.** `.env.example` holds public secrets and the mock provider lets anyone sign in as anyone. Before you deploy: replace every secret, use your own OIDC provider, remove the `oidc` service, and serve over HTTPS.
- `VITE_API_URL` is built into the web files: run `docker compose build` after you change it. Web and api must be on the same site, because the session cookie is `SameSite=Lax`.
- A reverse proxy in front of mcp must keep the original `Host` header (nginx: `proxy_set_header Host $http_host;`). mcp answers 403 when `Host` differs from the host of `MCP_URL`.
- A reverse proxy in front of api must pass WebSocket upgrades on `/socket.io/` and keep the `Origin` header. Without them the tasks page works, but shows changes from other tabs only after a reload.
- Create the OAuth client for an MCP client: `printf %s "$PASSWORD" | docker compose exec -T api node scripts/seed-mcp-client.ts <email> <name> <redirect-uri>`
- `docker compose down` keeps the data. `docker compose down --volumes` deletes it.

## Run the published images

Every [release](https://github.com/pasaweez/react-nestjs-boilerplate/releases) has a `server` and a `web` image, for amd64 and arm64. To try one without a build:

```sh
cp .env.example .env
VERSION=0.1.0 docker compose -f compose.yaml -f compose.images.yaml up --wait
```

Before 1.0.0, a new minor version may break your code. Image names, tags and how to release: `docs/RELEASING.md`.

## Remove the examples

1. Delete the example files and the generated Prisma client:

   ```sh
   git rm -r apps/api/src/examples apps/api/prisma/schema/examples \
     apps/mcp/src/examples apps/web/src/examples apps/web/src/routes/_authed/examples apps/web/e2e/examples \
     packages/schemas/src/examples scripts/test/cross/examples
   rm -rf apps/api/src/generated
   ```

2. Empty the four lists that name them:
   - `apps/api/src/examples.ts`: delete the three example imports and set `modules: []` and `jobs: []`.
   - `apps/mcp/src/examples.ts`: delete the `taskTools` import and set `tools: []`.
   - `apps/web/src/examples.ts`: set `nav: []`.
   - `packages/schemas/src/examples.ts`: delete every line that names `./examples/` and set `exampleEvents = {}` and `exampleSocketEvents = {}`.
3. Regenerate the API spec, the web client and the route tree: `pnpm spec:generate && pnpm build && pnpm format`
4. Remove the example packages and settings: `pnpm --filter @repo/api remove @nestjs/http-client @nestjs/throttler`, `pnpm --filter @repo/web remove socket.io-client`, and `HOLIDAY_COUNTRY` in `.env.example` (with its comment) and `compose.yaml`.
5. Drop the example table, and the tasks in it, with a new migration: `pnpm --filter @repo/api exec prisma migrate dev --name remove-examples`

## Read

- Why each library was picked, with measurements: `docs/WHY.md`
- Architecture: `docs/design/DESIGN.md`
- Decision records: `docs/adr/`
- Examples spec: `docs/spec/SPEC.md`
