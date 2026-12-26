# Holidays (example E2)

## What it shows

A public route with a rate limit, and a call to an external API with retries and a cache.

## Key files

- `holidays.controller.ts`: `GET /api/v1/public/holidays?year=2027`, open to anyone, limited per client IP.
- `holidays.service.ts`: the call to the OpenHolidays API, with a time limit, retries and a cache. An old list is served while a refresh runs or fails.
- `holidays.config.ts`: `HOLIDAY_COUNTRY` and `HOLIDAYS_API_URL`.
- `holidays.module.ts`: the Nest module that `src/examples.ts` lists, and the limit.
- `packages/schemas/src/examples/holidays.ts`: the zod schemas and the licence notice.
- `apps/web/src/examples/holidays/holiday-hint.tsx`: the hint under the due date of the task form.
- `apps/web/e2e/examples/holidays.spec.ts`: the browser test.

The cache and the counts are in the api process. For two or more api processes, see ADR-0017 and ADR-0036. Compose sets the trusted proxies of api. Without compose, set `TRUST_PROXY` behind a reverse proxy, or all clients share one count.

Contains information from [OpenHolidays API](https://www.openholidaysapi.org), which is made available here under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).

## Run

```sh
pnpm --filter @repo/api test src/examples/holidays
```

## Proof test

`holidays.test.ts`, "Upstream down, cached value served".
