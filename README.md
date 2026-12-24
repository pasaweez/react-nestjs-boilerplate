# react-nestjs-boilerplate

NestJS + React boilerplate. Prisma (SQLite, MongoDB), Better Auth with 2FA and passkeys, BullMQ, Socket.IO, MCP server, Turborepo, Docker.

Domain-agnostic: every feature has a small example on a `tasks` resource, and `pnpm examples:remove` deletes them all.

Status: the core (auth, webhooks, MCP, API docs, compose) is built. The examples are not.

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
- Create the OAuth client for an MCP client: `printf %s "$PASSWORD" | docker compose exec -T api node scripts/seed-mcp-client.ts <email> <name> <redirect-uri>`
- `docker compose down` keeps the data. `docker compose down --volumes` deletes it.

## Remove the examples

```sh
pnpm examples:remove
```

Commit your work first: it deletes files. It deletes the example folders listed in `docs/spec/SPEC.md` 3.1, empties each `src/examples.ts`, then regenerates the API specs and builds. If your database already has the example tables, run the migration command that it prints. No example is built yet, so today it changes no file in git.

`pnpm test:examples` checks the removal on a temporary copy of the repo with a test-only example. It needs Docker and the same free ports as the stack.

## Read

- Why each library was picked, with measurements: `docs/WHY.md`
- Architecture: `docs/design/DESIGN.md`
- Decision records: `docs/adr/`
- Examples spec: `docs/spec/SPEC.md`

The holiday example calls the OpenHolidays API (https://www.openholidaysapi.org). Contains information from OpenHolidays API, which is made available here under the Open Database License (ODbL) 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). Keep this notice, and the one in the date picker, while the example is in your project.
