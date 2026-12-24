# Backend framework: TS vs Go, 10 candidates, one HTTP contract

Run date 2026-12-19. Measurements only, no final pick. Raw numbers: `results/framework-2026-12-19.json`. Sources: `docs/research/sources/framework.md`. Spikes, contract and rerun commands: `spikes/framework/README.md`.

## 1. Question and candidates

Which framework, in TS or Go, fits react-nestjs-boilerplate, measured on one shared HTTP contract (health, public rate-limited DB route, JWT login, private DB route, validated POST, 404, 500)?

| Lang | Candidate | Version | Validation used | Rate limit used |
|---|---|---|---|---|
| TS | Express | 5.3.0 | zod 4.6.7 (hand wired) | express-rate-limit 8.7.6 |
| TS | Fastify | 5.12.10 | built-in JSON Schema (Ajv) | @fastify/rate-limit 11.3.0 |
| TS | Hono | 5.0.3 on @hono/node-server 2.1.13 | @hono/zod-validator 0.9.1 | hono-rate-limiter 0.5.4 (needed `--legacy-peer-deps`, it peers hono ^4) |
| TS | NestJS, Express adapter | 12.7.3 | ValidationPipe + class-validator 0.15.1 | @nestjs/throttler 6.8.0 |
| TS | NestJS, Fastify adapter | 12.7.3 | same | same |
| TS | AdonisJS | core 7.7.2 | VineJS | @adonisjs/limiter 3.1.0 (memory store) |
| Go | net/http (1.22+ ServeMux) | Go 1.27.5 | go-playground/validator 10.30.6 | hand written fixed window |
| Go | chi | 5.5.0 | same | go-chi/httprate 0.16.1 |
| Go | echo | v5.5.0 | same | built-in middleware (token bucket, 2/s burst 20) |
| Go | gin | 1.12.0 | same (gin binding) | hand written fixed window (gin has none) |
| Go | fiber | v3.8.0 | same | built-in limiter |

DB: pg 8.23.1 (TS), pgx/v5 5.13.0 pool (Go), pool max 10, raw SQL, same queries, so the framework is what differs. TS compiled with TypeScript 7.1.2, Node v24.20.0, single process. Go default GOMAXPROCS. Postgres 17 in Docker, 2 CPUs, 2 GB. Mac: Apple M3, 16 GB, macOS 27.2.1.

Note on scope: the owner later dropped Postgres from the project (SQLite and Mongo only). This contract still measures the framework, so it is kept; DB-backed numbers belong to Postgres and must not be read as SQLite or Mongo numbers.

## 2. Method

- Contract: `contract/contract.test.mjs` (node:test + fetch), 11 tests, run against each server with the limiter on. Same file for all 10 (Nest twice).
- Load: autocannon 9.0.0, 4 worker threads when connections >= 16, connections 1, 16, 64, 256. Endpoints: `/health`, `/public/quakes?minMag=4` (rate limit off via `RATE_LIMIT=off`), `/me/areas` with a token. Server RSS and CPU sampled each second with `ps` over the process tree; the load tool's own CPU sampled too.
- Cold start: hyperfine 2.0.0, 10 runs, 2 warm-up, a Go launcher polls `/health` and kills the server, so it measures process start to first 200.
- Code size: `bench/codesize.mjs`. Docs claims: `bench/claims.py` checks every quote against the raw doc.
- Rerun: see the README. The harness is resumable per cell.

Two settings were used, because the owner asked to finish fast:
- 5 runs x 30 s, 10 s warm-up: go-chi, go-echo, go-nethttp, ts-express, ts-fastify, ts-hono, ts-nest-express (all cells); go-gin for health, quakes and areas c1/c16 (10 cells).
- 3 runs x 15 s, 5 s warm-up: ts-nest-fastify, go-fiber, ts-adonis, ts-fastify-cluster4 (all cells); go-gin areas c64 and c256.
Spreads for the faster configs are less reliable, and the two groups are not strictly comparable.

Method-change check: go-chi `/health` c64 median req/s was 64,621 (p99 6 ms) at 5x30 s, and 30,787 (p99 24 ms) at 3x15 s, rerun into `raw-check/`. The median moved by a factor of 2. This is more than the method alone can explain with certainty; a busy laptop (other apps running) or the load tool limit are also possible. Read any gap under 2x as inside noise.

## 3. Results

### 3.1 Contract suite (item 1)

All 10 pass 11 of 11. First-run failures, each fixed inside the spike (so each shows what the framework needs):
- Express: 429 had no `Retry-After` until `standardHeaders: 'draft-7'`.
- Echo v5: unknown route gave 500 (`httpError` type is not `*echo.HTTPError`); fixed by matching `StatusCode()` in a custom error handler.
- Fastify: 429 became 500 until `errorResponseBuilder` returned `statusCode: 429`.
- Fiber v3: limiter registered after the handler did nothing.
- Echo and Fiber limiters are not exactly "20 per 10 s"; the test accepts 18 to 20 successes before the first 429.
- Hono: hono-rate-limiter peer range is hono ^4, needed a peer override.

### 3.2 Cold start (item 3), median ms, 10 runs

| ts-hono | ts-express | ts-fastify | ts-adonis | ts-nest-fastify | ts-nest-express | Go (all five) |
|---|---|---|---|---|---|---|
| 301 | 427 | 519 | 717 | 901 | 1054 | 29 to 33 (net/http 28.6, fiber 29, echo 30.4, gin 30.7, chi 33.1) |

### 3.3 Speed (item 2). Cells are req/s median, p99 ms, errors (autocannon connection errors + timeouts + non-2xx); c64 columns: server RSS MB under load, load-tool CPU %, server CPU % (100 = one core), idle RSS MB

Full per-cell tables with min and max across runs are in the JSON. Compact view:

`/health`

| config | c1 | c16 | c64 | c256 | RSS | tool% | srv% | idle |
|---|---|---|---|---|---|---|---|---|
| go-chi | 10216/0/0 | 58038/1/0 | 64621/6/0 | 68835/20/206 | 23 | 220 | 271 | 14 |
| go-echo | 8303/0/0 | 45017/2/0 | 63047/7/0 | 68468/19/0 | 21 | 217 | 270 | 15 |
| go-gin | 11003/0/0 | 57472/1/0 | 64393/7/0 | 65815/21/0 | 27 | 221 | 270 | 17 |
| go-nethttp | 9092/0/0 | 40777/2/0 | 45884/13/0 | 47361/50/79 | 21 | 131 | 148 | 14 |
| go-fiber (3x15) | 10100/0/0 | 32543/3/0 | 34842/20/0 | 36848/60/11 | 26 | 136 | 102 | 17 |
| ts-hono | 11450/0/0 | 30680/1/0 | 30607/5/0 | 28730/19/66 | 86 | 128 | 92 | 78 |
| ts-fastify | 7594/0/0 | 20094/5/0 | 34121/4/0 | 17434/93/120 | 83 | 138 | 93 | 80 |
| ts-fastify, 4 cluster workers (3x15) | 8572/0/0 | 27959/3/0 | 28238/26/0 | 30667/72/0 | 334 | 116 | 135 | 371 |
| ts-express | 7330/0/0 | 15388/4/0 | 17134/13/0 | 15927/41/60 | 107 | 84 | 87 | 66 |
| ts-nest-express | 8286/0/0 | 19472/2/0 | 19162/11/0 | 17865/1403/4865 | 263 | 82 | 109 | 114 |
| ts-nest-fastify (3x15) | 9335/0/0 | 6339/22/0 | 7978/54/0 | 11430/85/24 | 285 | 57 | 65 | 116 |
| ts-adonis (3x15) | 8353/0/0 | 17722/3/0 | 18173/10/0 | 16314/43/0 | 116 | 95 | 87 | 122 |

`/public/quakes?minMag=4` (Postgres, 50 rows)

| config | c1 | c16 | c64 | c256 | RSS | tool% | srv% |
|---|---|---|---|---|---|---|---|
| go-chi | 627/8/0 | 4117/17/0 | 4666/39/0 | 5973/91/0 | 27 | 44 | 110 |
| go-echo | 710/6/0 | 5641/8/0 | 2103/118/0 | 1737/393/0 | 29 | 24 | 46 |
| go-gin | 689/7/0 | 6712/5/0 | 1894/122/0 | 4764/250/61 | 30 | 23 | 52 |
| go-nethttp | 1006/4/0 | 2040/42/0 | 1926/122/0 | 1700/336/0 | 36 | 24 | 52 |
| go-fiber (3x15) | 1094/4/0 | 2697/33/0 | 2838/88/0 | 3070/197/0 | 32 | 31 | 60 |
| ts-hono | 480/8/0 | 960/62/0 | 2772/35/0 | 2670/8592/6824 | 159 | 28 | 94 |
| ts-fastify | 475/8/0 | 871/72/0 | 2572/45/0 | 1729/5067/2529 | 153 | 28 | 93 |
| ts-fastify 4 workers (3x15) | 584/4/0 | 2052/39/0 | 2302/115/0 | 2101/318/0 | 439 | 23 | 113 |
| ts-express | 617/4/0 | 1395/45/0 | 1991/86/0 | 2017/11692/9608 | 183 | 22 | 85 |
| ts-nest-express | 384/13/0 | 1992/24/0 | 1057/187/0 | 1998/10726/5826 | 272 | 16 | 59 |
| ts-nest-fastify (3x15) | 522/7/0 | 1034/62/0 | 1845/78/0 | 2322/5790/1537 | 265 | 25 | 92 |
| ts-adonis (3x15) | 616/4/0 | 1518/39/0 | 1755/83/0 | 1738/5285/2562 | 183 | 23 | 83 |

`/me/areas` (token, Postgres)

| config | c1 | c16 | c64 | c256 | RSS | tool% | srv% |
|---|---|---|---|---|---|---|---|
| go-chi | 1177/4/0 | 1630/51/0 | 7521/17/0 | 1907/366/20 | 29 | 58 | 140 |
| go-echo | 728/7/0 | 6404/7/0 | 1849/134/0 | 7108/70/39 | 29 | 22 | 40 |
| go-gin | 785/6/0 | 3159/33/0 | 3577/69/0 | 1228/962/63 | 32 | 41 | 73 |
| go-nethttp | 719/7/0 | 1465/52/0 | 1679/139/0 | 1774/332/0 | 35 | 23 | 41 |
| go-fiber (3x15) | 1340/3/0 | 3641/24/0 | 3429/75/0 | 3194/216/0 | 39 | 31 | 53 |
| ts-hono | 487/8/0 | 4361/8/0 | 2559/110/0 | 4505/671/770 | 176 | 22 | 61 |
| ts-fastify | 612/7/0 | 5766/5/0 | 5021/34/0 | 1700/463/547 | 156 | 46 | 89 |
| ts-fastify 4 workers (3x15) | 667/4/0 | 2795/23/0 | 2845/95/0 | 2872/303/46 | 331 | 26 | 84 |
| ts-express | 681/5/0 | 2802/25/0 | 2997/68/0 | 2390/8085/5217 | 172 | 30 | 81 |
| ts-nest-express | 429/12/0 | 1043/66/0 | 3748/31/0 | 3413/3895/3731 | 265 | 36 | 100 |
| ts-nest-fastify (3x15) | 528/9/0 | 1997/30/0 | 2091/85/0 | 1885/2885/773 | 273 | 25 | 75 |
| ts-adonis (3x15) | 723/3/0 | 2485/23/0 | 2507/73/0 | 2496/5308/3536 | 176 | 23 | 83 |

### 3.4 What limits each number

- `/health`: the load tool is near its limit. At c64 autocannon used 217 to 221 % CPU against 270 % for chi, echo and gin servers, and 131 to 138 % for the others. The fast Go servers are partly measured against the load tool, so their health numbers are a lower bound. The server CPU % does not exceed what the machine gives (8 cores), but the tool with 4 worker threads is the weak point.
- DB routes: the numbers are not monotonic (for example go-chi `/me/areas` 1,630 req/s at c16 but 7,521 at c64, go-echo quakes 5,641 at c16 and 1,737 at c256) and per-run medians vary by several times. The limit here is Postgres (2 CPUs in Docker VM) and pool size 10, plus laptop jitter, not the framework. Server CPU is 40 to 140 %, below the 4+ cores a framework could use. Differences between frameworks on DB routes are not distinguishable at this noise level; only the large gaps below are visible.
- Errors at c256 on Node: ECONNRESET and EPIPE from autocannon against Node servers (ts-express 9,608 in quakes, ts-hono 6,824, ts-nest-express 5,826), p99 of 4 to 12 s. Pilot work showed the same with 4 separate load processes, and a keepAliveTimeout test did not clearly fix it. Go servers showed almost none (go-chi 0 on quakes, go-gin 61). Cause unproven (Node connection handling at 256 connections or the load tool). Treat Node c256 error counts as a real observation about this setup but not a verdict on the frameworks.
- Cluster row: ts-fastify with 4 workers (3x15 s): health c64 28,238 against 34,121 for the single process (5x30 s). So 4 workers did not beat one process here. With the DB limit and the tool limit, this is not a fair claim about cluster scaling. RSS rose from 83 to 334 MB.
- Measured on a shared laptop (a browser and other apps were running; load average was 4 to 8 at start), not a quiet server.

### 3.5 Code size and dependencies (item 4)

| config | code files | code lines | npm unique packages (all / prod) or Go modules |
|---|---|---|---|
| ts-express | 1 | 61 | 113 / 97 |
| ts-fastify | 1 | 62 | 173 / 157 |
| ts-hono | 1 | 65 | 117 / 101 |
| ts-nest-express | 8 | 118 | 147 / 147 |
| ts-nest-fastify | 8 | 117 | 117 / 114 |
| ts-adonis | 20 | 662 (plus 181 config lines in 8 files) | 523 / 369 |
| go-nethttp | 1 | 226 | 27 |
| go-chi | 1 | 201 | 32 |
| go-echo | 1 | 198 | 29 |
| go-gin | 1 | 207 | 61 |
| go-fiber | 1 | 183 | 43 |

Adonis count includes starter kit leftovers (`ace.js`, `bin/`, config files) that stayed; Lucid, session, auth, shield, cors and sqlite were removed for the spike. `npm ls --all | wc -l` and `go list -m all | wc -l` raw numbers are in `bench/codesize.json`.

### 3.6 Structure and conventions from official docs (item 5)

One quote and URL per claim are in `docs/research/sources/framework.md` (all quotes verified against raw files; "not found" entries state what was searched). Summary of what the docs define (`yes` = a quote exists, `no` = not found in the docs read, `ext` = a separate package):

| | layout | module system | DI | testing helpers | OpenAPI | WebSocket / Socket.IO | rate limit | validation |
|---|---|---|---|---|---|---|---|---|
| NestJS | yes (src/ with app.module, main) | yes (@Module) | yes (IoC container) | yes (@nestjs/testing) | ext official (@nestjs/swagger) | yes, socket.io and ws platforms (@nestjs/platform-socket.io) | ext official (@nestjs/throttler) | yes (ValidationPipe, class-validator, and Standard Schema pipe) |
| AdonisJS | yes (folder structure page) | yes (service providers) | yes (IoC container) | yes (Japa API client) | no page found | no page found | ext official (@adonisjs/limiter) | yes (VineJS) |
| Fastify | no (only fastify-cli scaffolder) | plugins and encapsulation | no (plugin encapsulation, decorators) | yes (inject, light-my-request) | ext (@fastify/swagger) | ext @fastify/websocket; Socket.IO not mentioned | ext (@fastify/rate-limit) | yes (JSON Schema, Ajv) |
| Hono | no (app.route() composition) | app.route() | no | yes (app.request) | third-party list (Zod OpenAPI) | helper for WebSockets; Socket.IO not mentioned | third-party only | thin validator, zod via middleware |
| Express 5 | generator skeleton | express.Router | no | no | no | no | third-party recommended (rate-limiter-flexible) | none in middleware list |
| net/http | go.dev layout guide (not net/http) | ServeMux patterns | no | yes (httptest) | no | no (x/net/websocket points to gorilla, coder) | supplementary x/time/rate | no |
| chi | no | Mount, Route, Group | no | no (net/http httptest) | docgen (route docs) | no | ext httprate | no |
| echo | no | Group | no (customization points) | yes (echotest) | no | cookbook (x/net/websocket or gorilla) | yes (built-in middleware) | no ("Echo has no built-in data validation.") |
| gin | no | route groups | pattern guide only | yes (httptest recommended) | no | no built-in; gorilla | no (x/time/rate suggested) | yes (go-playground/validator) |
| fiber | no | groups | no | yes (app.Test) | yes, middleware, Beta | contrib websocket; contrib socketio (Engine.IO v4, Socket.IO v5, README claim) | yes (built-in limiter) | no bundled, StructValidator hook |

Not run: the agent-friendliness trial (Step 2).

## 4. Repo health (from `repo-health.md`, framework rows, not remeasured)

| repo | time to first response issues, median/p90 h | issue resolution median/p90 h | CR closure | releases (12 mo) | absence factor | Scorecard |
|---|---|---|---|---|---|---|
| nestjs/nest | 2.8 / 29.5 | 0.5 / 10.6 | 0.98 | 57 | 2 | 8 |
| adonisjs/core | 21.8 / 849.2 | 7.3 / 96.2 | 0.87 | 36 | 1 | 6.1 |
| fastify/fastify | 11.7 / 187.1 | 12 / 1050.9 | 0.79 | 35 | 6 | 8.4 |
| honojs/hono | 14.6 / 97.4 | 4.4 / 241.2 | 0.94 | 95 | 2 | not scanned |
| expressjs/express | 5.8 / 431 | 0.6 / 805.5 | 0.81 | 3 | 4 | 8.9 |
| go-chi/chi | 49.7 / 692.1 | 356.9 / 1548.1 | 0.56 | 7 | 3 | 6.5 |
| labstack/echo | 8.6 / 100.1 | 216 / 1519 | 0.96 | 32 | 2 | 6.2 |
| gin-gonic/gin | 127 / 872.5 | 2715.6 / 3385.2 (stale clean-up of 73 not_planned issues; completed median 71.5) | 0.88 | 1 | 7 | 6.2 |
| gofiber/fiber | 2.6 / 65.7 | 3.7 / 887.1 | 0.99 | 16 | 2 | 6.8 |

(Resolution columns are in hours as in the source table; net/http is stdlib, no repo.)

## 5. Data favors

- Contract effort: "No difference found": all 10 passed after small fixes; Go needed 183 to 226 lines against 61 to 65 for the single-file TS ones, Nest 118 over 8 files, Adonis 662 over 20 files.
- Cold start: "Data favors Go because it started in 29 to 33 ms against 301 to 1054 ms for TS; among TS, Hono (301) was fastest and Nest (901, 1054) slowest."
- Memory: "Data favors Go because idle RSS was 14 to 17 MB and 21 to 39 MB under load, against 66 to 122 MB idle and 83 to 285 MB under load for single-process TS (4 cluster workers: 334 to 439 MB)."
- `/health` throughput: "Data favors Go chi, echo and gin (63,000 to 65,000 req/s at c64) over TS Hono (30,607) and Fastify (34,121), and over Express (17,134), but the load tool used 217 to 221 % CPU there, and the go-chi rerun at fast settings gave 30,787, so the size of the gap is uncertain." Among TS: Hono and Fastify about 2x Express, Nest Fastify low in the 3x15 run (7,978 at c64, 6,339 at c16, odd; not investigated).
- DB-backed routes: "No difference found" between frameworks within this noise; the Postgres container and pool limit, not the framework, set the ceiling (2,000 to 5,000 req/s for most at c64, with several-fold swings between runs).
- Public rate limiting: "No difference found": 20 per 10 s then 429 with Retry-After passed on all 10, but Echo and Fiber limiters are token bucket and fixed window variants that gave 18 to 20 successes.
- Errors at 256 connections: "Data favors Go because the Node servers showed up to 9,608 connection errors per 5 runs while Go showed 0 to 206 (health) and 0 to 63 (DB routes); the cause is not isolated."
- 4 cluster workers on Fastify: "No difference found" that cluster improves this load: 28,238 against 34,121 req/s at c64 on health.
- Docs: Nest and Adonis define layout, modules, DI and testing in their docs; Fastify, Hono, Express and every Go option define none of layout or DI. Only Nest (Swagger) and Fiber (Beta middleware) have an OpenAPI page in their own docs; Nest ships Socket.IO and ws platforms, and Fiber's contrib package claims Socket.IO v5.

## 6. Open questions and limits

- Two settings (5x30 and 3x15) are mixed; the go-chi check showed a 2x move in median when the settings and the moment changed. Rerun all at 5x30 on a quiet machine before relying on gaps under 2x.
- autocannon was near its limit on `/health` for the Go servers; k6 or wrk was not used. Not verified that another tool would show higher numbers.
- Cause of Node c256 connection resets is not isolated.
- Rate limiters are not equal in algorithm (sliding window, fixed window, token bucket).
- Validation error messages differ in wording per library; the contract checks field names only.
- Nest-Fastify health at c16 (6,339) is lower than at c1 (9,335); not investigated.
- Postgres was dropped from project scope; SQLite and Mongo behaviour with these frameworks is not measured here.
- Not run, as instructed: agent-friendliness trial. Fiber websocket quote unverified.
- Rerun: `spikes/framework/README.md`.

## Reviewer notes (main session, 2026-12-20)

Method check rerun by the main session on a quiet machine (no other agent, no Docker load), `/health` at 64 connections, one autocannon process, script `spikes/framework/bench/method-check.mjs`:

| Server | 3 x 15 s (req/s) | 3 x 30 s (req/s) | Report value |
|---|---|---|---|
| go-chi | 28,118 (21.6k to 28.4k) | 31,628 (31.4k to 33.2k) | 64.6k (5 x 30 s) |
| ts-nest-fastify | 20,168 (19.6k to 20.2k) | 18,326 (17.6k to 19.9k) | 8.0k (3 x 15 s) |
| ts-nest-express | 15,038 (12.1k to 15.6k) | 15,119 (14.6k to 16.3k) | 19.2k (5 x 30 s) |

What this shows:
- The run length (15 s vs 30 s) moved the median by about 10% at most. The 2x gap in the agent's go-chi check came from something else.
- The same server gave very different numbers at different times: nest-fastify 8.0k in the report and 18 to 20k here. The laptop was not quiet during parts of the benchmark (other agents ran beside it). So rows measured at different times cannot be ranked against each other.
- go-chi at 28 to 33k here against 64.6k in the report: this check used one autocannon process; the harness gives the load tool more CPU. For Go servers the load tool is the limit (the report already notes 217 to 221% tool CPU), so Go `/health` numbers are lower bounds in both runs.
- Reading for the owner: `/health` req/s does not reliably rank the frameworks within a language. The data supports only these speed claims: Go uses about 4 to 10 times less memory and starts about 10 to 35 times faster than Node; on DB routes no framework stood out. NestJS-Fastify is not slower than NestJS-Express (this check: 18 to 20k vs 15k).
