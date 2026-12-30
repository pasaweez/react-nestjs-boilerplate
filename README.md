<div align="center">

# React NestJS Boilerplate

A full-stack TypeScript monorepo with sign-in, webhooks, background jobs, live updates and an MCP server.

[![CI](https://github.com/pasaweez/react-nestjs-boilerplate/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/pasaweez/react-nestjs-boilerplate/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/pasaweez/react-nestjs-boilerplate)](https://github.com/pasaweez/react-nestjs-boilerplate/releases)
[![License: MIT](https://img.shields.io/github/license/pasaweez/react-nestjs-boilerplate)](LICENSE)

[Quick start](#quick-start) · [Features](#features) · [Architecture](#architecture) · [Development](#development) · [Documentation](#documentation)

<img src="docs/showcase/app.gif" width="800" alt="The tasks page: add a task, set another one to Done, open the list of finished tasks, switch the page to Thai, and switch back to English.">

</div>

| Example app                                                           | API reference                                                                             |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| ![Tasks page with a form and three open tasks](docs/images/tasks.png) | ![API reference with public, private and webhook sections](docs/images/api-reference.png) |

## Features

- **Authentication.** Users sign in with a password, a passkey or one OIDC provider, and can turn on two-factor codes. [Better Auth](https://www.better-auth.com) runs it.
- **Private routes by default.** The API asks for a session on every route that is not marked `@Public()`.
- **Shared types.** The API and the web app use the same zod schemas. The build generates TanStack Query hooks from the OpenAPI document, and CI fails when that document is out of date.
- **Outgoing webhooks.** A worker signs each event with [Standard Webhooks](https://www.standardwebhooks.com), retries failed deliveries and keeps a log. An outbox saves the event in the same transaction as the data.
- **Background jobs.** BullMQ runs queues and timed jobs on Redis.
- **Ready for more languages.** The web app has English and Thai, with [Lingui](https://lingui.dev) message catalogs and a language switch. The Thai text has not been reviewed by a person.
- **Live updates.** Socket.IO sends each event only to the user it belongs to.
- **MCP server.** AI agents sign in with OAuth or an API key and call your tools.
- **Tests.** CI runs unit, cross-service and browser tests on every pull request.
- **Agent-ready.** [`AGENTS.md`](AGENTS.md) gives coding agents the way of working, the rules and where new code goes. `pnpm check` runs the fast checks with one command. `.claude/settings.json` lets Claude Code run the checks without asking, and it does not let it open `.env`.

The core has no business domain. [Small examples](#examples) show the features in separate folders, so you can remove them.

## Tech stack

| Layer    | Tools                                                                          |
| -------- | ------------------------------------------------------------------------------ |
| Web      | React 19, Vite 8, TanStack Router and Query, Tailwind CSS 4, shadcn/ui, Lingui |
| API      | NestJS 12 on Fastify, zod 4, Better Auth, Socket.IO, OpenAPI 3.1 (Scalar)      |
| Data     | Prisma, with SQLite for `api` and MongoDB for `events`                         |
| Jobs     | BullMQ, Redis 7                                                                |
| Agents   | Official MCP TypeScript SDK                                                    |
| Tooling  | TypeScript 5, pnpm 11, Turborepo, Vitest, Playwright, Oxlint, Prettier         |
| Delivery | Docker Compose, GitHub Actions, images on ghcr.io for amd64 and arm64          |

The [decision records](docs/adr/README.md) say why each one was picked.

## Quick start

You need Docker with Compose. Click **Use this template** at the top of the GitHub page to create your own repository, or clone this one:

```sh
git clone https://github.com/pasaweez/react-nestjs-boilerplate.git
cd react-nestjs-boilerplate
cp .env.example .env
docker compose up --wait
```

| URL                            | What          |
| ------------------------------ | ------------- |
| http://localhost:8080          | Web app       |
| http://localhost:8080/api/docs | API reference |
| http://localhost:8080/mcp      | MCP server    |

To put every path under a prefix, such as `/shop/app`, set `BASE_PATH=/shop` in `.env` before the build ([Deployment](docs/DEPLOYMENT.md#public-paths)). Upgrading a copy of 0.4.0 or older breaks paths: follow the [upgrade steps](docs/DEPLOYMENT.md#upgrade-from-040).

Open the web app and sign up with any email and a password of at least 8 characters.

`docker compose down` keeps the data. `docker compose down --volumes` deletes it.

> [!WARNING]
> This stack is for one machine. `.env.example` holds public secrets, and the mock sign-in provider lets anyone sign in as anyone. Read [Deployment](docs/DEPLOYMENT.md) before other people can reach it.

<details>
<summary>Run the published images, without a build</summary>

Each [release](https://github.com/pasaweez/react-nestjs-boilerplate/releases) has an `api`, an `events`, an `mcp` and a `web` image. Use them with the files of the same release, from a clone of this repository:

```sh
git checkout v0.5.0
cp .env.example .env
VERSION=0.5.0 docker compose -f compose.yaml -f compose.images.yaml up --wait
```

Releases up to 0.4.0 have a `server` image in place of `api`, `events` and `mcp`, and they use the old ports: the web app on 5173, the API on 3000 and MCP on 3001.

</details>

<details>
<summary>Try "Sign in with OIDC"</summary>

The button goes to a mock provider. On its page, enter any user name and claims such as these:

```json
{ "email": "you@example.test", "email_verified": true, "name": "You" }
```

</details>

<details>
<summary>Connect an MCP client</summary>

Create a key on the **API keys** page. The client sends it as `Authorization: Bearer <key>`.

To use OAuth instead, create an OAuth client first. Use the email and password of an account without two-factor sign-in:

```sh
printf %s "$PASSWORD" | docker compose exec -T api node scripts/seed-mcp-client.ts <email> <name> <redirect-uri>
```

</details>

## Architecture

```mermaid
flowchart LR
    user([Browser]) --> gateway[gateway<br/>nginx]
    agent([AI agent]) --> gateway
    gateway --> web[web<br/>React]
    gateway -->|REST, Socket.IO| api[api<br/>NestJS]
    gateway -->|MCP| mcp[mcp<br/>MCP SDK]
    mcp --> api
    api --> sqlite[(SQLite)]
    api --> events[events<br/>NestJS]
    api <-->|jobs| redis[(Redis)]
    redis --> worker[worker]
    events --> mongo[(MongoDB)]
    worker --> mongo
    worker -->|signed webhooks| endpoint([Webhook endpoint])
```

- `gateway` is the way in to the stack. It sends the public paths on and answers 404 to the rest.
- The browser sends every request for data to `api`, which owns users, sessions and the event outbox.
- `events` stores webhook endpoints and deliveries. `worker` is a second entry point of the same app, and it sends the webhooks.
- `api` and `events` each have their own database. Neither opens the other's.

```
apps/
  web/            React app
  api/            REST API, auth, live updates, timed jobs
  events/         webhook endpoints, deliveries and the worker
  mcp/            MCP server
  docs/           docs site, it shows docs/
gateway/          nginx config of the gateway
packages/
  schemas/        zod schemas and types that all apps share
  nest-common/    code that the NestJS apps share
scripts/test/     tests across services
docs/             architecture, spec and decisions
```

[`ARCHITECTURE.md`](docs/ARCHITECTURE.md) has the flows, the security limits and [where new code goes](docs/ARCHITECTURE.md#where-new-code-goes).

## Development

You need Node 26 and pnpm 11. Node 26 has no corepack, so install pnpm with `npm install -g pnpm@11`. Run `pnpm install` first. Run `pnpm build` before the first `pnpm lint`, because lint reads generated files.

| Command                            | What it does                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `pnpm check`                       | Runs types, unit tests, API document and message catalog checks, lint, format |
| `pnpm build`                       | Builds every app except the docs site                                         |
| `pnpm docs:dev`                    | Runs the docs site on http://localhost:3100, without search                   |
| `pnpm docs:build`                  | Builds the docs site with search, and fails on a broken link                  |
| `pnpm docs:serve`                  | Shows the built docs site on http://localhost:3100, with search               |
| `pnpm test`                        | Runs the unit tests                                                           |
| `pnpm test:repo`                   | Runs the tests across services (needs Docker)                                 |
| `pnpm test:e2e`                    | Runs the browser tests (webhook tests need Docker)                            |
| `pnpm test:e2e:base-path`          | Runs browser tests on two stacks, `/demo` and `/shop` (needs Docker)          |
| `pnpm typecheck`                   | Checks types                                                                  |
| `pnpm lint` and `pnpm format`      | Lints and formats the code                                                    |
| `pnpm spec:generate`               | Updates the API documents after a route or schema change                      |
| `docker compose up --wait --build` | Rebuilds and runs the stack with your changes                                 |

Before the first browser test, run `pnpm --filter @repo/web exec playwright install chromium`. Do not run `test:e2e` and `test:repo` at the same time, because they share containers.

`pnpm add` saves an exact version, unless you type a range such as `cors@2`. pnpm refuses a version that is less than a day old. If you need one, run the command in a terminal and answer `y`, or add each `name@version` from the error under `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`.

### Make it yours

1. Change the project name in `package.json` and `compose.yaml`, the owner and name of the images in `compose.images.yaml`, the page title in `apps/web/index.html`, and the `title` in `apps/docs/docusaurus.config.ts`.
2. Change `APP_NAME` in `apps/api/src/auth/auth.ts`. Users see it in their authenticator app and passkey prompt.
3. Change the links in `README.md` and `.github/ISSUE_TEMPLATE/config.yml`, and the name in `LICENSE`.
4. [Remove the examples](#remove-the-examples) when you no longer need them.

### Add a language

1. Add its code to `locales` in `apps/web/lingui.config.ts` and in `apps/web/src/i18n.ts`.
2. Add its name, in that language, to `NAMES` in `apps/web/src/components/language-switcher.tsx`.
3. Run `pnpm --filter @repo/web run i18n:extract`, then translate the new file in `apps/web/src/locales/`.

### Keep English only

1. Delete `apps/web/src/locales/th.po`, `apps/web/src/components/language-switcher.tsx` and `apps/web/e2e/language.spec.ts`.
2. Remove `<LanguageSwitcher />` and its import from `apps/web/src/features/layout/layout.tsx` and `apps/web/src/features/auth/auth-page.tsx`.
3. Remove `'th'` from `locales` in `apps/web/lingui.config.ts` and in `apps/web/src/i18n.ts`, and the cases with `th` from `apps/web/src/i18n.test.ts`.
4. Run `pnpm --filter @repo/web run i18n:extract`, then `pnpm check`.

### Remove the docs site

The Markdown files in `docs/` stay.

1. `git rm -r apps/docs`, then delete what is left of the folder: `rm -rf apps/docs`.
2. Remove `docs:dev`, `docs:build` and `docs:serve` from `package.json`, `core-js` from `pnpm-workspace.yaml`, the `pnpm docs:build` step and its comment from `.github/workflows/ci.yml`, `.docusaurus` from `.gitignore` (with its comment) and `.dockerignore`, and `!apps/docs/` from `.prettierignore`.
3. Remove the lines about the site: in `README.md` the `docs/` line of the tree, the three `docs:` commands, the `title` in "Make it yours", `&& pnpm docs:build` at the end of "Remove the examples", and this section. In `AGENTS.md` the "Docs site" line. In `docs/README.md` the sentences about the site, its search and `pnpm docs:build`. In `docs/ARCHITECTURE.md` the `docs/` line of the folder tree.
4. In `docs/adr/`, set the status of record 0050 to `deprecated`, in the file and in the index, and correct the count in the index.
5. Run `pnpm install`, then `pnpm check`. About 100 of the packages stay in the lockfile, such as webpack: they are optional parts of packages that `web` uses.

## Examples

Six examples use one small `tasks` resource. The seventh reads public holidays from an external API.

| Example         | What it shows                                                                       |
| --------------- | ----------------------------------------------------------------------------------- |
| Tasks           | Private REST API, database and web page                                             |
| Due reminders   | A timed job that sends a webhook and a live message                                 |
| Task webhooks   | A `task.completed` event, from the outbox to the delivery                           |
| Live tasks      | Changes from other tabs over Socket.IO                                              |
| Task tools      | MCP tools that list, create and complete tasks                                      |
| Attachments     | File upload with a type and size check, private download, and clean removal         |
| Public holidays | Public route with a rate limit, and an external API client with retries and a cache |

The [tasks](apps/api/src/examples/tasks/README.md) and [holidays](apps/api/src/examples/holidays/README.md) READMEs list the key files.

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
   - `apps/web/src/examples.ts`: delete the `msg` import and set `nav: []`.
   - `packages/schemas/src/examples.ts`: delete every line that names `./examples/` and set `exampleEvents = {}` and `exampleSocketEvents = {}`.
3. Regenerate the API spec, the web client and the route tree, and drop the example texts from the message catalog: `pnpm spec:generate && pnpm build && pnpm --filter @repo/web run i18n:extract && pnpm format`
4. Remove the example packages and settings: `pnpm --filter @repo/api remove @nestjs/http-client @nestjs/throttler`, `pnpm --filter @repo/api remove @fastify/multipart`, `pnpm --filter @repo/web remove socket.io-client`, and `HOLIDAY_COUNTRY` and `ATTACHMENTS_DIR` in `.env.example` and `compose.yaml`. Also remove the `ATTACHMENTS_DIR` line in `apps/api/src/testing.ts` and `apps/web/e2e/setup.ts`, `apps/api/attachments` in `.gitignore` and `.dockerignore`, and `client_max_body_size` in `gateway/default.conf.template`, each line with its comment.
5. Drop the example tables, and the data in them, with a new migration: `pnpm --filter @repo/api exec prisma migrate dev --name remove-examples`. Also delete the files of the attachments: `apps/api/attachments` here, and `/data/attachments` on the volume of each deployment.
6. In `AGENTS.md`, "How to work", name one of your own features in place of `apps/api/src/examples/tasks/`.
7. Step 1 deleted `apps/web/e2e/examples/base-path.spec.ts`, which used the tasks example. `apps/web/e2e/gateway.spec.ts` stays: remove only `examples/base-path` from the `test:e2e:base-path` script in `package.json`.
8. In `docs/`, delete what describes the examples:
   - `SPEC.md`: the section `## Examples`, the **Examples** line at the top, and in K8 the words about task due dates.
   - `CONTEXT.md`: the section `### Tasks` and the `task.completed` examples. Change the title and the first paragraph to your domain.
   - `ARCHITECTURE.md`: in "Where new code goes", the `tasks.prisma-repository.ts` and holidays examples. In "Paged lists", the line that names `examples/tasks/`. In "API surfaces", the holidays example. In "Security", the attachments. In "Limits", the holiday cache, the example tasks, their attachments and files, the limit of 20 attachments and the 500 tasks.
   - `DEPLOYMENT.md`: in "In front of api", say "the page" in place of "the tasks page". Delete the section "Backup of attachments", `client_max_body_size` with its comment in the nginx example, "Body size", the 6 MB limit with its link in "Limits of the gateway", and `ATTACHMENTS_DIR` in the upgrade steps.
   - `images/`: the pictures show the examples. Replace them, and the table at the top of `README.md`.

   Then run `pnpm format && pnpm docs:build`.

## Project status

The core and the examples above work with one `api` process. Incoming webhooks are [not built](docs/SPEC.md#not-built). Before 1.0.0, a new minor version may break your code.

## Documentation

| Document                               | What is in it                                          |
| -------------------------------------- | ------------------------------------------------------ |
| [Documentation](docs/README.md)        | Where each document goes, and page templates           |
| [Deployment](docs/DEPLOYMENT.md)       | What to change before you deploy, and proxy rules      |
| [Architecture](docs/ARCHITECTURE.md)   | Services, flows, where new code goes, security, limits |
| [Decision records](docs/adr/README.md) | One page for each decision                             |
| [Spec](docs/SPEC.md)                   | What each feature does, and the test that proves it    |
| [Releasing](docs/RELEASING.md)         | Versions, image names and release steps                |

## Contributing

[Open an issue](https://github.com/pasaweez/react-nestjs-boilerplate/issues/new/choose) for a bug or an idea. Pull requests follow [Conventional Commits](https://www.conventionalcommits.org). Report a security problem [in private](https://github.com/pasaweez/react-nestjs-boilerplate/security/advisories/new).

## License

[MIT](LICENSE)
