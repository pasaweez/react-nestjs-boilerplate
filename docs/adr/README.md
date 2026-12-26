# Architecture decision records

Format: MADR 4 (Context and Problem Statement, Decision Drivers, Considered Options, Decision Outcome with Consequences and Confirmation, Pros and Cons of the Options, More Information).

Status: `accepted` = picked by the owner on 2026-12-20 or later. `proposed` = waiting for the owner. `superseded by N` = replaced by record N; the body is kept as history.

Records 0001 to 0050 come from the template. A new project keeps them with their numbers, because code and documents cite them, and starts its own at 0051. Records 0001, 0040, 0043 and 0050 are about the template itself.

The records keep their first text. What is true now is in [ARCHITECTURE.md](../ARCHITECTURE.md) and [SPEC.md](../SPEC.md).

Sources: a record may name `DESIGN.md`, `SPEC.md` with a section number, `spikes/`, `results/`, or a report such as `security.md 3.3`. These are files in the archive ([ADR-0043](0043-experiments-and-research-live-outside-the-template.md)): [reports](https://github.com/pasaweez/react-nestjs-boilerplate/tree/d1bdd93b113c8db5e484ad1ee2a850dedfbc58bb/docs/research), [design](https://github.com/pasaweez/react-nestjs-boilerplate/blob/d1bdd93b113c8db5e484ad1ee2a850dedfbc58bb/docs/design/DESIGN.md), [spec](https://github.com/pasaweez/react-nestjs-boilerplate/blob/d1bdd93b113c8db5e484ad1ee2a850dedfbc58bb/docs/spec/SPEC.md), [library comparison](https://github.com/pasaweez/react-nestjs-boilerplate/blob/d1bdd93b113c8db5e484ad1ee2a850dedfbc58bb/docs/WHY.md), [spikes](https://github.com/pasaweez/react-nestjs-boilerplate/tree/d1bdd93b113c8db5e484ad1ee2a850dedfbc58bb/spikes). The timings come from one laptop and a few runs, so read them as a hint.

| # | Decision | Status |
|---|---|---|
| 0001 | [Bangkok weather app as the demo](0001-bangkok-weather-app-as-the-demo.md) | superseded by 0040 |
| 0002 | [TypeScript for the backend](0002-typescript-for-the-backend.md) | accepted |
| 0003 | [NestJS with the Fastify adapter](0003-nestjs-with-the-fastify-adapter.md) | accepted |
| 0004 | [Folders follow NestJS feature modules](0004-folders-follow-nestjs-feature-modules.md) | accepted |
| 0005 | [NestJS exceptions and exception filters for errors](0005-nestjs-exceptions-and-exception-filters-for-errors.md) | accepted |
| 0006 | [One database per service: SQLite or MongoDB, no Postgres](0006-one-database-per-service-sqlite-or-mongodb-no-postgres.md) | accepted |
| 0007 | [Prisma as the data library](0007-prisma-as-the-data-library.md) | accepted |
| 0008 | [Prisma 7 for SQLite services and Prisma 6 for MongoDB services](0008-prisma-7-for-sqlite-services-and-prisma-6-for-mongodb.md) | accepted |
| 0009 | [BullMQ for queue and scheduler](0009-bullmq-for-queue-and-scheduler.md) | accepted |
| 0010 | [Socket.IO with the sharded Redis adapter](0010-socket-io-with-the-sharded-redis-adapter.md) | accepted |
| 0011 | [ioredis as the Redis client](0011-ioredis-as-the-redis-client.md) | accepted |
| 0012 | [argon2id with @node-rs/argon2 for passwords](0012-argon2id-with-node-rs-argon2-for-passwords.md) | accepted |
| 0013 | [Better Auth with a thin in-house Nest guard](0013-better-auth-with-a-thin-in-house-nest-guard.md) | accepted |
| 0014 | [zod through the NestJS 12 Standard Schema pipe](0014-zod-through-the-nestjs-12-standard-schema-pipe.md) | accepted |
| 0015 | [Code-first OpenAPI 3.1 with @nestjs/swagger, Scalar and a CI drift check](0015-code-first-openapi-3-1-with-nestjs-swagger-scalar-and-a-ci.md) | accepted |
| 0016 | [orval TanStack Query hooks with a throwing mutator](0016-orval-tanstack-query-hooks-with-a-throwing-mutator.md) | accepted |
| 0017 | [@nestjs/http-client with a cockatiel breaker and a single-flight cache](0017-nestjs-http-client-with-a-cockatiel-breaker-and-a-single.md) | accepted |
| 0018 | [Standard Webhooks with a transactional outbox and receiver dedup](0018-standard-webhooks-with-a-transactional-outbox-and-receiver.md) | accepted |
| 0019 | [pnpm workspaces and Turborepo for the monorepo](0019-pnpm-workspaces-and-turborepo-for-the-monorepo.md) | accepted |
| 0020 | [Vitest as the test runner](0020-vitest-as-the-test-runner.md) | accepted |
| 0021 | [Oxlint and Prettier for lint and format](0021-oxlint-and-prettier-for-lint-and-format.md) | accepted |
| 0022 | [TanStack Router with file-based routes and TanStack Query](0022-tanstack-router-with-file-based-routes-and-tanstack-query.md) | accepted |
| 0023 | [React SPA with shadcn/ui and Tailwind](0023-react-spa-with-shadcn-ui-and-tailwind.md) | accepted |
| 0024 | [Official MCP TypeScript SDK as a separate server](0024-official-mcp-typescript-sdk-as-a-separate-server.md) | accepted |
| 0025 | [Service split: api on SQLite, alerts on MongoDB](0025-service-split-api-on-sqlite-alerts-on-mongodb.md) | superseded by 0041 |
| 0026 | [The worker is a second entry point of the events app](0026-the-worker-is-a-second-entry-point-of-the-alerts-app.md) | accepted |
| 0027 | [Repository interface per module with one Prisma implementation](0027-repository-interface-per-module-with-one-prisma.md) | accepted |
| 0028 | [Folder tree and placement rules](0028-folder-tree-and-placement-rules.md) | accepted |
| 0029 | [One Prisma major per workspace package](0029-one-prisma-major-per-workspace-package.md) | accepted |
| 0030 | [Public, private and internal API boundary with a default-deny guard](0030-public-private-and-internal-api-boundary-with-a-default-deny.md) | accepted |
| 0031 | [api is the only gateway; internal calls carry a shared token](0031-api-is-the-only-gateway-internal-calls-carry-a-shared-token.md) | accepted |
| 0032 | [Live push through a BullMQ queue consumed by api](0032-live-push-through-a-bullmq-queue-consumed-by-api.md) | accepted |
| 0033 | [Outbox in alerts (MongoDB), relay in the worker entry](0033-outbox-in-alerts-mongodb-relay-in-the-worker-entry.md) | superseded by 0042 |
| 0034 | [Shared zod schemas in a package with no Nest imports](0034-shared-zod-schemas-in-a-package-with-no-nest-imports.md) | accepted |
| 0035 | [SSRF controls for customer webhook URLs](0035-ssrf-controls-for-customer-webhook-urls.md) | accepted |
| 0036 | [@nestjs/throttler with Redis storage for the public API](0036-nestjs-throttler-with-redis-storage-for-the-public-api.md) | accepted |
| 0037 | [CI images to ghcr.io and docker compose](0037-ci-images-to-ghcr-io-and-docker-compose.md) | accepted |
| 0038 | [AGENTS.md with a CLAUDE.md that imports it](0038-agents-md-with-a-claude-md-that-imports-it.md) | accepted |
| 0039 | [Better Auth security settings](0039-better-auth-security-settings.md) | accepted |
| 0040 | [Domain-agnostic boilerplate with removable examples](0040-domain-agnostic-boilerplate-with-removable-examples.md) | accepted |
| 0041 | [Service roles: api on SQLite, events on MongoDB](0041-service-roles-api-on-sqlite-events-on-mongodb.md) | accepted |
| 0042 | [Event outbox in api (SQLite), handed to events through BullMQ](0042-event-outbox-in-api-sqlite-handed-to-events-through-bullmq.md) | accepted |
| 0043 | [Experiments and research live outside the template](0043-experiments-and-research-live-outside-the-template.md) | accepted |
| 0044 | [Lingui for the text of the web app](0044-lingui-for-web-i18n.md) | accepted |
| 0045 | [One `BASE_PATH` in front of every public path](0045-one-base-path-for-every-public-path.md) | accepted |
| 0046 | [An nginx gateway is the way in to the compose stack](0046-an-nginx-gateway-is-the-way-in-to-the-compose-stack.md) | accepted |
| 0047 | [One cursor contract for paged lists](0047-one-cursor-contract-for-paged-lists.md) | accepted |
| 0048 | [Attachments are files on the api volume](0048-attachments-are-files-on-the-api-volume.md) | accepted |
| 0049 | [One image for each app](0049-one-image-for-each-app.md) | accepted |
| 0050 | [Docusaurus shows the docs folder](0050-docusaurus-shows-the-docs-folder.md) | accepted |

Amended on 2026-12-24 for one api process, see the last lines of each: 0010, 0017, 0032 and 0036.

Corrected against the code on 2026-12-26, see the last lines of each: 0015, 0016, 0019, 0021, 0022, 0034 and 0038. The decisions did not change.

Amended on 2026-12-26 for the gateway, see the last lines of each: 0037 and 0045.

Amended on 2026-12-26 for the split images, see the last lines: 0037.

Accepted but not built (2026-12-24): the adapter of 0010, 0032, and the receiver half of 0018.

Count: 47 accepted, 3 superseded (50 records).
