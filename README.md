<div align="center">

# React NestJS Boilerplate

A full-stack TypeScript monorepo with sign-in, webhooks, background jobs, live updates and an MCP server already wired together.

[![CI](https://github.com/pasaweez/react-nestjs-boilerplate/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/pasaweez/react-nestjs-boilerplate/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/pasaweez/react-nestjs-boilerplate)](https://github.com/pasaweez/react-nestjs-boilerplate/releases)
[![License: MIT](https://img.shields.io/github/license/pasaweez/react-nestjs-boilerplate)](LICENSE)

[Quick start](#quick-start) · [Features](#features) · [Architecture](#architecture) · [Development](#development) · [Documentation](#documentation)

</div>

| Example app                                                           | API reference                                                                             |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| ![Tasks page with a form and three open tasks](docs/images/tasks.png) | ![API reference with public, private and webhook sections](docs/images/api-reference.png) |

## Features

- **Authentication**: email and password, two-factor codes, passkeys, one OIDC provider, and API keys for MCP clients, with [Better Auth](https://www.better-auth.com).
- **Private by default**: every API route needs a session unless it is marked `@Public()`.
- **Typed from API to page**: shared zod schemas, a generated OpenAPI document, and generated TanStack Query hooks. CI fails when the API document is out of date.
- **Outgoing webhooks**: signed with [Standard Webhooks](https://www.standardwebhooks.com), sent through an outbox, with retries and a delivery log.
- **Background jobs**: BullMQ queues and timed jobs on Redis.
- **Live updates**: Socket.IO events that reach only the user they belong to.
- **MCP server**: AI agents sign in with OAuth or an API key and call your tools.
- **Tests at three levels**: unit, cross-service and browser tests, all in CI.
- **Ready for coding agents**: [`AGENTS.md`](AGENTS.md) holds the commands, the rules, and where new code goes.

The core has no business domain. [Small examples](#examples) show the features, stay apart from the core, and can be removed.

## Tech stack

| Layer    | Tools                                                                     |
| -------- | ------------------------------------------------------------------------- |
| Web      | React 19, Vite 8, TanStack Router and Query, Tailwind CSS 4, shadcn/ui    |
| API      | NestJS 12 on Fastify, zod 4, Better Auth, Socket.IO, OpenAPI 3.1 (Scalar) |
| Data     | Prisma, with SQLite for `api` and MongoDB for `events`                    |
| Jobs     | BullMQ, Redis 7                                                           |
| Agents   | Official MCP TypeScript SDK                                               |
| Tooling  | TypeScript 5, pnpm 11, Turborepo, Vitest, Playwright, Oxlint, Prettier    |
| Delivery | Docker Compose, GitHub Actions, images on ghcr.io for amd64 and arm64     |

[Why each library was picked](docs/WHY.md) has the options, the measurements and the trade-offs.

## Quick start

You need Docker with Compose. Click **Use this template** at the top of the GitHub page to create your own repository, or clone this one:

```sh
git clone https://github.com/pasaweez/react-nestjs-boilerplate.git
cd react-nestjs-boilerplate
cp .env.example .env
docker compose up --wait
```

| URL                        | What          |
| -------------------------- | ------------- |
| http://localhost:5173      | Web app       |
| http://localhost:3000/docs | API reference |
| http://localhost:3001/mcp  | MCP server    |

Open the web app and sign up with any email and a password of at least 8 characters.

`docker compose down` keeps the data. `docker compose down --volumes` deletes it.

> [!WARNING]
> This stack is for one machine. `.env.example` holds public secrets, and the mock sign-in provider lets anyone sign in as anyone. Read [Deployment](docs/DEPLOYMENT.md) before other people can reach it.

<details>
<summary>Run the published images, without a build</summary>

Every [release](https://github.com/pasaweez/react-nestjs-boilerplate/releases) has a `server` and a `web` image:

```sh
cp .env.example .env
VERSION=0.1.0 docker compose -f compose.yaml -f compose.images.yaml up --wait
```

</details>

<details>
<summary>Try "Sign in with OIDC"</summary>

The button goes to a mock provider. On its page, enter any user name, and claims such as:

```json
{ "email": "you@example.test", "email_verified": true, "name": "You" }
```

</details>

<details>
<summary>Connect an MCP client</summary>

Create a key on the **API keys** page. The client sends it as `Authorization: Bearer <key>`. To sign in with OAuth, first create a client for it. Use the email and password of an account without two-factor sign-in:

```sh
printf %s "$PASSWORD" | docker compose exec -T api node scripts/seed-mcp-client.ts <email> <name> <redirect-uri>
```

</details>

## Architecture

```mermaid
flowchart LR
    user([Browser]) --> web[web<br/>React]
    user -->|REST, Socket.IO| api[api<br/>NestJS]
    agent([AI agent]) -->|MCP| mcp[mcp<br/>MCP SDK]
    mcp --> api
    api --> sqlite[(SQLite)]
    api --> events[events<br/>NestJS]
    api <-->|jobs| redis[(Redis)]
    redis --> worker[worker]
    events --> mongo[(MongoDB)]
    worker --> mongo
    worker -->|signed webhooks| endpoint([Webhook endpoint])
```

- `api` is the only way in for the browser. It owns users, sessions and the event outbox.
- `events` stores webhook endpoints and deliveries. `worker` is the same app with a second entry point, and it sends the webhooks.
- `api` and `events` each have their own database. Neither opens the other's.

```
apps/
  web/            React app
  api/            REST API, auth, live updates, timed jobs
  events/         webhook endpoints, deliveries and the worker
  mcp/            MCP server
packages/
  schemas/        zod schemas and types that all apps share
  nest-common/    code that the NestJS apps share
scripts/test/     tests across services
docs/             design, decisions and research
spikes/           experiments behind the decisions
```

[`DESIGN.md`](docs/design/DESIGN.md) has the full design and [where new code goes](docs/design/DESIGN.md#where-new-code-goes).

## Development

You need Node 24 and pnpm 11. Run `pnpm install` first, and `pnpm build` before the first `pnpm lint`: lint reads generated files.

| Command                            | What it does                                             |
| ---------------------------------- | -------------------------------------------------------- |
| `pnpm build`                       | Builds every app                                         |
| `pnpm test`                        | Unit tests                                               |
| `pnpm test:repo`                   | Tests across services (needs Docker)                     |
| `pnpm test:e2e`                    | Browser tests (needs Docker)                             |
| `pnpm typecheck`                   | Checks types                                             |
| `pnpm lint` and `pnpm format`      | Lints, and formats the code                              |
| `pnpm spec:generate`               | Updates the API documents after a route or schema change |
| `docker compose up --wait --build` | Rebuilds and runs the stack with your changes            |

Before the first browser test, run `pnpm --filter @repo/web exec playwright install chromium`. Do not run `test:e2e` and `test:repo` at the same time: they share containers.

### Make it yours

1. Change the project name in `package.json` and `compose.yaml`, the owner and name of the images in `compose.images.yaml`, and the page title in `apps/web/index.html`.
2. Change `APP_NAME` in `apps/api/src/auth/auth.ts`. Users see it in their authenticator app and passkey prompt.
3. Change the links in `README.md` and `.github/ISSUE_TEMPLATE/config.yml`, and the name in `LICENSE`.
4. [Remove the examples](#remove-the-examples) when you no longer need them.

## Examples

Each example shows features of the core on a small `tasks` resource or a public API.

| Example         | What it shows                                                                       |
| --------------- | ----------------------------------------------------------------------------------- |
| Tasks           | Private REST API, database and web page                                             |
| Due reminders   | A timed job that sends a webhook and a live message                                 |
| Task webhooks   | A `task.completed` event, from the outbox to the delivery                           |
| Live tasks      | Changes from other tabs over Socket.IO                                              |
| Task tools      | MCP tools that list, create and complete tasks                                      |
| Public holidays | Public route with a rate limit, and an external API client with retries and a cache |

The key files are listed in the READMEs of [tasks](apps/api/src/examples/tasks/README.md) and [holidays](apps/api/src/examples/holidays/README.md).

### Remove the examples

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

## Project status

The core and the examples above are built, for one `api` process. Inbound webhooks are designed but not built: [why](spikes/example-need/README.md). Before 1.0.0, a new minor version may break your code.

## Documentation

| Document                               | What is in it                                     |
| -------------------------------------- | ------------------------------------------------- |
| [Deployment](docs/DEPLOYMENT.md)       | What to change before you deploy, and proxy rules |
| [Architecture](docs/design/DESIGN.md)  | Services, flows, folders and threat check         |
| [Library choices](docs/WHY.md)         | Why each library was picked, with measurements    |
| [Decision records](docs/adr/README.md) | One page for each decision                        |
| [Examples spec](docs/spec/SPEC.md)     | What each example must do                         |
| [Releasing](docs/RELEASING.md)         | Versions, image names and release steps           |

## Contributing

[Open an issue](https://github.com/pasaweez/react-nestjs-boilerplate/issues/new/choose) for a bug or an idea. Pull requests follow [Conventional Commits](https://www.conventionalcommits.org). Report a security problem [in private](https://github.com/pasaweez/react-nestjs-boilerplate/security/advisories/new).

## License

[MIT](LICENSE)
