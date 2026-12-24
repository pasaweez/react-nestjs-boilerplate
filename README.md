# react-nestjs-boilerplate

NestJS + React boilerplate. Prisma (SQLite, MongoDB), Better Auth with 2FA and passkeys, BullMQ, Socket.IO, MCP server, Turborepo, Docker.

Domain-agnostic: every feature has a small example on a `tasks` resource, and `pnpm examples:remove` deletes them all.

Status: design and spec done, apps not built yet.

- Why each library was picked, with measurements: `docs/WHY.md`
- Architecture: `docs/design/DESIGN.md`
- Decision records: `docs/adr/`
- Examples spec: `docs/spec/SPEC.md`

The holiday example calls the OpenHolidays API (https://www.openholidaysapi.org). Contains information from OpenHolidays API, which is made available here under the Open Database License (ODbL) 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). Keep this notice, and the one in the date picker, while the example is in your project.
