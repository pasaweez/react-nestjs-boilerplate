# Repo health for candidate libraries (measurements only)

Run date 2026-12-19. Window 2025-12-19 to 2026-12-19 (365 days, UTC dates, both ends included). Script version `064c3ca`. Raw numbers: `results/repo-health-2026-12-19.json`. Regenerate with `python3 -I scripts/repo-health/report.py`. This file lists measurements. It makes no recommendation.

## Name fixes and gaps

- Go `net/http` is Go standard library, so it has no repo to measure here.
- Renamed on GitHub: `prisma/prisma` resolves to `prisma/orm` (area data-ts). Numbers below are for the new name.
- Every repo in the list resolved.
- Archived: `googollee/go-socket.io`.

## Flags in this run

- `prisma/orm`: absence factor read only the newest 6000 of 7958 window commits (page cap).
- `socketio/socket.io-redis-adapter`: 0 GitHub releases in the window, so the count is tags: 0.
- `googollee/go-socket.io`: 0 GitHub releases in the window, so the count is tags: 0.
- `gorilla/websocket`: 0 GitHub releases in the window, so the count is tags: 0.
- `robfig/cron`: 0 GitHub releases in the window, so the count is tags: 0.
- `connor4312/cockatiel`: 0 GitHub releases in the window, so the count is tags: 0.
- `hashicorp/go-retryablehttp`: 0 GitHub releases in the window, so the count is tags: 0.
- `sinclairzx81/typebox`: 0 GitHub releases in the window, so the count is tags: 126.
- `supermacro/neverthrow`: 0 GitHub releases in the window, so the count is tags: 0.
- `pnpm/pnpm`: issue resolution is CAPPED. At least one single day had more than 1,000 closed issues, and GitHub search returns at most 1,000 per query, so n is a lower bound and the median/p90 cover only the issues returned.

## Tables

Cell formats: time to first response is `median / p90` in hours, `n` = sample size (`+` means the 100-item cap was hit), `none` = items with no response (left out of the median and p90). Issue resolution is `median / p90` days. Closure ratio is closed-or-merged / opened. Absence factor shows commits and distinct authors behind it. Scorecard is the overall score, then M Maintained, CR Code-Review, V Vulnerabilities, SP Security-Policy, C Contributors (0 to 10, -1 means the check could not decide, `n/a` means the API response had no such check).

### framework-ts

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| nestjs/nest | 2.8 / 29.5 (n=100+, none=32) | 10.7 / 166.2 (n=100+, none=61) | 0.5 / 10.6 (n=295)<br>completed 0.5/12 n=262; not_planned 0.1/1.4 n=31; other n=2 | 0.98 (2476/2531) | 57 (rel) | 2026-12-18 | 2 (3551 commits, 220 authors) | 8 (M:10 CR:7 V:n/a SP:9 C:n/a) | branch master, 10 open issues |
| adonisjs/core | 21.8 / 849.2 (n=30, none=8) | 51.6 / 296.5 (n=54, none=34) | 7.3 / 96.2 (n=28)<br>completed 5.3/102.2 n=23; not_planned 35.5/72.3 n=5 | 0.87 (47/54) | 36 (rel) | 2026-11-30 | 1 (151 commits, 13 authors) | 6.1 (M:10 CR:1 V:n/a SP:10 C:n/a) | branch 7.x, 5 open issues |
| fastify/fastify | 11.7 / 187.1 (n=100+, none=33) | 1.4 / 40.5 (n=100+, none=27) | 12 / 1050.9 (n=117)<br>completed 17.6/1009.4 n=90; not_planned 2.8/486.6 n=23; other n=4 | 0.79 (644/816) | 35 (rel) | 2026-12-18 | 6 (405 commits, 130 authors) | 8.4 (M:10 CR:8 V:n/a SP:10 C:n/a) | branch main, 78 open issues |
| honojs/hono | 14.6 / 97.4 (n=100+, none=28) | 0.2 / 77.9 (n=100+, none=35) | 4.4 / 241.2 (n=235)<br>completed 4.6/285.4 n=224; not_planned 0.7/29.6 n=11 | 0.94 (761/810) | 95 (rel) | 2026-12-14 | 2 (583 commits, 126 authors) | not scanned | branch main, 316 open issues |
| expressjs/express | 5.8 / 431 (n=80, none=30) | 3.1 / 378 (n=100+, none=23) | 0.6 / 805.5 (n=73)<br>completed 5.7/974.5 n=43; not_planned 0.2/644.7 n=22; other n=8 | 0.81 (400/491) | 3 (rel) | 2026-10-09 | 4 (82 commits, 42 authors) | 8.9 (M:10 CR:10 V:10 SP:10 C:10) | branch master, 116 open issues |

### framework-go

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| go-chi/chi | 49.7 / 692.1 (n=22, none=11) | 68.9 / 392 (n=100+, none=63) | 356.9 / 1548.1 (n=34)<br>completed 400.5/1550.5 n=32; not_planned 0/0 n=2 | 0.56 (122/218) | 7 (rel) | 2026-10-14 | 3 (59 commits, 31 authors) | 6.5 (M:10 CR:6 V:n/a SP:10 C:n/a) | branch master, 50 open issues |
| labstack/echo | 8.6 / 100.1 (n=64, none=19) | 222.5 / 1167.4 (n=100+, none=57) | 216 / 1519 (n=129)<br>completed 273.7/1544.9 n=125; not_planned 0.8/59.1 n=4 | 0.96 (305/317) | 32 (rel) | 2026-12-12 | 2 (205 commits, 63 authors) | 6.2 (M:10 CR:1 V:n/a SP:10 C:n/a) | branch master, 8 open issues |
| gin-gonic/gin | 127 / 872.5 (n=46, none=15) | 39.7 / 322.2 (n=100+, none=66) | 2715.6 / 3385.2 (n=111)<br>completed 71.5/1319.3 n=38; not_planned 2914/3489.2 n=73 | 0.88 (347/395) | 1 (rel) | 2026-02-28 | 7 (88 commits, 47 authors) | 6.2 (M:10 CR:9 V:n/a SP:0 C:n/a) | branch master, 609 open issues |
| gofiber/fiber | 2.6 / 65.7 (n=100+, none=46) | 2.9 / 15.9 (n=100+, none=5) | 3.7 / 887.1 (n=236)<br>completed 4.7/892.5 n=194; not_planned 1/608.9 n=40; other n=2 | 0.99 (899/904) | 16 (rel) | 2026-12-14 | 2 (4661 commits, 126 authors) | 6.8 (M:10 CR:3 V:n/a SP:10 C:n/a) | branch main, 13 open issues |

### data-ts

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| mikro-orm/mikro-orm | 9.1 / 104.3 (n=100+, none=76) | 27.8 / 102.2 (n=100+, none=55) | 0.4 / 13.4 (n=451)<br>completed 0.4/13.4 n=428; not_planned 0.3/7 n=22; other n=1 | 0.97 (1331/1375) | 70 (rel) | 2026-12-18 | 1 (1718 commits, 96 authors) | 6.5 (M:10 CR:0 V:n/a SP:10 C:n/a) | branch master, 14 open issues |
| typeorm/typeorm | 65.7 / 1166.3 (n=100+, none=80) | 32 / 320.8 (n=100+, none=76) | 76.5 / 1999.3 (n=183)<br>completed 103.8/2166.1 n=153; not_planned 12.2/814.2 n=18; other n=12 | 0.82 (833/1013) | 9 (rel) | 2026-12-03 | 3 (451 commits, 78 authors) | 7.2 (M:10 CR:10 V:n/a SP:10 C:n/a) | branch master, 509 open issues |
| prisma/orm (was prisma/prisma) | 50.6 / 281.9 (n=100+, none=65) | 1.1 / 17.7 (n=100+, none=25, 7 excl) | 21.5 / 1851.8 (n=350)<br>completed 18/934.5 n=267; not_planned 87.8/2346.6 n=64; other n=19 | 0.93 (1626/1746) | 44 (rel) | 2026-12-17 | 1 (6000 commits, 50 authors CAPPED) | 6.8 (M:10 CR:10 V:n/a SP:10 C:n/a) | branch main, 2654 open issues |
| drizzle-team/drizzle-orm | 11.2 / 104.2 (n=100+, none=43) | 164.4 / 280.8 (n=100+, none=87) | 284.6 / 857.2 (n=760)<br>completed 300.3/863.7 n=737; not_planned 50/446.6 n=14; other n=9 | 0.47 (402/847) | 30 (rel) | 2026-11-20 | 1 (20 commits, 5 authors) | not scanned | branch main, 1430 open issues |
| kysely-org/kysely | 41.5 / 317.9 (n=100+, none=76) | 7.5 / 7.5 (n=100+, none=99) | 4.2 / 439.4 (n=120)<br>completed 5.9/438.9 n=101; not_planned 0.6/436.4 n=11; other n=8 | 0.95 (660/692) | 28 (rel) | 2026-12-17 | 1 (550 commits, 34 authors) | 7.2 (M:10 CR:0 V:0 SP:10 C:10) | branch master, 208 open issues |
| sequelize/sequelize | 108.2 / 488.4 (n=81, none=54) | 53.3 / 420.8 (n=100+, none=56) | 39 / 2624.1 (n=38)<br>completed 136.5/2773.2 n=27; not_planned 0.1/0.1 n=11 | 0.72 (343/473) | 2 (rel) | 2026-03-07 | 1 (321 commits, 31 authors) | 6.6 (M:10 CR:6 V:n/a SP:10 C:n/a) | branch main, 943 open issues |
| Automattic/mongoose | 28 / 202.8 (n=100+, none=65) | 27.1 / 168.5 (n=100+, none=40) | 8.2 / 723.6 (n=210)<br>completed 8.1/861 n=205; not_planned 35.3/53.8 n=5 | 0.93 (698/749) | 84 (rel) | 2026-12-15 | 1 (2168 commits, 133 authors) | 6.9 (M:10 CR:6 V:n/a SP:9 C:n/a) | branch master, 173 open issues |
| mongodb/node-mongodb-native | - / - (n=0, none=0) | 29.9 / 188.9 (n=100+, none=26) | - / - (n=0) | 0.94 (332/352) | 15 (rel) | 2026-12-17 | 2 (220 commits, 18 authors) | 6.3 (M:10 CR:8 V:n/a SP:0 C:n/a) | branch main, 0 open issues, issues disabled |

### data-go

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| sqlc-dev/sqlc | 163.8 / 2918.7 (n=95, none=50) | 103.8 / 275 (n=100+, none=92) | 97.1 / 952 (n=83)<br>completed 134.8/975.3 n=71; not_planned 68.7/765.4 n=11; other n=1 | 0.94 (389/414) | 2 (rel) | 2026-04-22 | 1 (156 commits, 11 authors) | 4.5 (M:10 CR:0 V:n/a SP:0 C:n/a) | branch main, 592 open issues |
| go-gorm/gorm | 177.6 / 1267.4 (n=93, none=67) | 84.3 / 625.4 (n=100+, none=89) | 544.5 / 918.6 (n=123)<br>completed 87.2/732.2 n=23; not_planned 594/934.7 n=100 | 0.3 (48/159) | 1 (rel) | 2026-06-25 | 5 (22 commits, 16 authors) | 4.1 (M:1 CR:8 V:n/a SP:0 C:n/a) | branch master, 450 open issues |
| ent/ent | 287.1 / 1956.9 (n=19, none=10) | 0.9 / 386.3 (n=54, none=32) | 32.8 / 421.3 (n=10)<br>completed 32.8/421.3 n=10 | 0.57 (31/54) | 1 (rel) | 2026-03-23 | 2 (16 commits, 8 authors) | 4.4 (M:2 CR:8 V:n/a SP:0 C:n/a) | branch master, 501 open issues |
| uptrace/bun | 216.5 / 1315.8 (n=59, none=39) | 191 / 748.8 (n=100+, none=46) | 37.9 / 218.6 (n=66)<br>completed 25.5/327.5 n=36; not_planned 38.4/77.9 n=30 | 0.81 (104/128) | 3 (rel) | 2026-10-03 | 3 (145 commits, 41 authors) | 4.7 (M:10 CR:8 V:n/a SP:0 C:n/a) | branch master, 23 open issues |
| mongodb/mongo-go-driver | - / - (n=0, none=0) | 26.4 / 160.6 (n=100+, none=20) | - / - (n=0) | 0.96 (481/503) | 23 (rel) | 2026-12-10 | 3 (475 commits, 23 authors) | 7.5 (M:10 CR:8 V:0 SP:10 C:10) | branch master, 0 open issues, issues disabled |

### websocket

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| socketio/socket.io | 131.6 / 1077.9 (n=59, none=24) | 49.5 / 655.9 (n=100+, none=60) | 378.4 / 1533.1 (n=91)<br>completed 376.7/1540.2 n=90; not_planned 589.8/589.8 n=1 | 0.62 (92/149) | 36 (rel) | 2026-12-18 | 1 (196 commits, 46 authors) | 6.7 (M:10 CR:3 V:n/a SP:10 C:n/a) | branch main, 165 open issues |
| socketio/socket.io-redis-adapter | 479.9 / 3274.5 (n=6, none=3) | 2.6 / 2.6 (n=7, none=6) | 125.6 / 157.6 (n=2)<br>completed 125.6/157.6 n=2 | 0.43 (3/7) | 0 (tags) | 2024-03-13 (latest tag commit 2024-03-13) | 1 (3 commits, 2 authors) | 4.7 (M:0 CR:2 V:n/a SP:0 C:n/a) | branch main, 40 open issues |
| googollee/go-socket.io | - / - (n=0, none=0) | - / - (n=0, none=0) | - / - (n=0) | - (0/0) | 0 (tags) | 2023-09-02 (latest tag commit 2023-08-21) | 1 (1 commits, 1 authors) | 4.4 (M:0 CR:6 V:n/a SP:0 C:n/a) | ARCHIVED, branch master, 0 open issues |
| zishang520/socket.io | 10.9 / 24.1 (n=13, none=4) | 42.7 / 417.7 (n=68, none=53) | 42.8 / 244.7 (n=13)<br>completed 42.8/244.7 n=13 | 0.94 (64/68) | 11 (rel) | 2026-09-22 | 1 (145 commits, 6 authors) | 6.9 (M:10 CR:1 V:n/a SP:10 C:n/a) | branch main, 4 open issues |
| coder/websocket | 12.9 / 879.9 (n=14, none=9) | 20.5 / 317.7 (n=54, none=29, 1 excl) | 355.3 / 1871.5 (n=4)<br>completed 355.3/604.9 n=2; not_planned 1194/2148.9 n=2 | 0.54 (29/54) | 3 (rel) | 2026-12-18 | 1 (23 commits, 9 authors) | not scanned | branch master, 59 open issues |
| gorilla/websocket | 1774.8 / 4233.2 (n=12, none=7) | 280.2 / 5268.8 (n=28, none=13) | 0 / 0 (n=3)<br>completed 0/0 n=2; not_planned 0/0 n=1 | 0.21 (6/28) | 0 (tags) | 2024-06-14 (latest tag commit 2024-06-14) | None (0 commits, 0 authors) | 3.9 (M:0 CR:2 V:n/a SP:10 C:n/a) | branch main, 53 open issues |

### queue

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| taskforcesh/bullmq | 61.7 / 510.4 (n=100+, none=59) | 15.4 / 83.8 (n=100+, none=52, 2 excl) | 5.6 / 130 (n=154)<br>completed 5.8/131.9 n=153; not_planned 1.6/1.6 n=1 | 0.9 (1347/1505) | 319 (rel) | 2026-12-18 | 2 (1110 commits, 63 authors) | 7.4 (M:10 CR:10 V:n/a SP:0 C:n/a) | branch master, 309 open issues |
| timgit/pg-boss | 19.1 / 302.2 (n=100+, none=31) | 0.2 / 56.6 (n=100+, none=8) | 8.3 / 368 (n=111)<br>completed 8.1/442.6 n=105; not_planned 112.4/149.8 n=5; other n=1 | 1 (293/294) | 102 (rel) | 2026-12-18 | 1 (1212 commits, 75 authors) | 5.3 (M:10 CR:4 V:n/a SP:10 C:n/a) | branch master, 6 open issues |
| nats-io/nats-server | 7.1 / 181.3 (n=100+, none=50) | 12.9 / 137.9 (n=100+, none=19) | 7.9 / 612.2 (n=212)<br>completed 8.6/595.7 n=205; not_planned 0.1/3.3 n=6; other n=1 | 0.98 (1003/1021) | 73 (rel) | 2026-12-15 | 2 (2206 commits, 105 authors) | 7.6 (M:10 CR:10 V:n/a SP:9 C:n/a) | branch main, 471 open issues |
| hibiken/asynq | 1753.1 / 4888.1 (n=18, none=12) | 443.3 / 1341 (n=89, none=66) | 554.1 / 1288.5 (n=10)<br>completed 554.1/1288.5 n=10 | 0.58 (52/89) | 1 (rel) | 2026-02-03 | 2 (38 commits, 14 authors) | 4.2 (M:5 CR:9 V:n/a SP:0 C:n/a) | branch master, 219 open issues |
| ThreeDotsLabs/watermill | 913.8 / 2504.6 (n=14, none=8) | 418.6 / 2628.3 (n=64, none=24) | 250.3 / 1036.6 (n=11)<br>completed 188.3/1069.5 n=10; not_planned 1036.6/1036.6 n=1 | 0.86 (55/64) | 2 (rel) | 2026-08-25 | 2 (24 commits, 10 authors) | 5.2 (M:8 CR:10 V:n/a SP:0 C:n/a) | branch master, 79 open issues |
| riverqueue/river | 6.9 / 45.8 (n=56, none=7) | 2.4 / 90.6 (n=100+, none=38) | 5 / 393.1 (n=57)<br>completed 5.5/372 n=54; not_planned 0/671.7 n=3 | 0.93 (415/446) | 54 (rel) | 2026-12-18 | 1 (388 commits, 26 authors) | 6.2 (M:10 CR:3 V:n/a SP:0 C:n/a) | branch master, 32 open issues |

### scheduler

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| nestjs/schedule | 375.4 / 1700.3 (n=6, none=2) | 24.3 / 373.3 (n=100+, none=95) | 0.2 / 68 (n=6)<br>completed 0.2/68 n=6 | 0.99 (288/290) | 8 (rel) | 2026-11-13 | 1 (321 commits, 9 authors) | 3.5 (M:10 CR:0 V:n/a SP:0 C:n/a) | branch master, 1 open issues |
| Hexagon/croner | 13 / 1193.7 (n=33, none=23) | 13.7 / 37.2 (n=100+, none=69) | 10 / 133.1 (n=36)<br>completed 10/134.8 n=33; not_planned 0/0 n=3 | 0.99 (165/166) | 30 (rel) | 2026-12-17 | 2 (326 commits, 33 authors) | not scanned | branch master, 2 open issues |
| robfig/cron | 749.6 / 749.6 (n=8, none=7) | - / - (n=16, none=16) | - / - (n=0) | 0.62 (10/16) | 0 (tags) | none (latest tag commit 2020-01-04) | None (0 commits, 0 authors) | 2.5 (M:0 CR:3 V:n/a SP:0 C:n/a) | branch master, 118 open issues |
| go-co-op/gocron | 5.3 / 2394.4 (n=22, none=15) | 45.9 / 377.7 (n=100+, none=53) | 2.9 / 56.8 (n=21)<br>completed 3.6/78.3 n=20; other n=1 | 0.83 (93/112) | 9 (rel) | 2026-11-18 | 4 (91 commits, 29 authors) | 6.6 (M:10 CR:9 V:n/a SP:10 C:n/a) | branch v2, 5 open issues |

### cache

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| redis/ioredis | 4.9 / 27.5 (n=52, none=1) | 6.3 / 45.8 (n=100+, none=7) | 979.4 / 1670.5 (n=227)<br>completed 637.9/2069.8 n=78; not_planned 1001.3/1591.2 n=148; other n=1 | 0.97 (246/254) | 15 (rel) | 2026-12-14 | 4 (196 commits, 71 authors) | not scanned | branch main, 117 open issues |
| redis/node-redis | 15.5 / 52.7 (n=93, none=12) | 13.7 / 60.2 (n=100+, none=9) | 834.7 / 1643.3 (n=303)<br>completed 20.7/1681 n=144; not_planned 1055.5/1620.1 n=159 | 0.99 (508/515) | 10 (rel) | 2026-11-23 | 4 (488 commits, 100 authors) | 6.7 (M:10 CR:9 V:n/a SP:10 C:n/a) | branch master, 70 open issues |
| redis/go-redis | 20.9 / 164.3 (n=100+, none=52) | 27.8 / 90 (n=100+, none=12) | 10.4 / 400.3 (n=142)<br>completed 7.5/186.1 n=126; not_planned 436.1/1249.2 n=16 | 0.93 (702/759) | 14 (rel) | 2026-11-27 | 5 (609 commits, 143 authors) | 7.6 (M:10 CR:10 V:n/a SP:10 C:n/a) | branch master, 35 open issues |
| redis/rueidis | 14 / 123.4 (n=40, none=22) | 53.3 / 323.5 (n=100+, none=30) | 6.6 / 170.9 (n=35)<br>completed 7.8/172.7 n=34; other n=1 | 0.73 (90/124) | 12 (rel) | 2026-12-17 | 11 (175 commits, 74 authors) | 5.4 (M:10 CR:5 V:n/a SP:0 C:n/a) | branch main, 15 open issues |

### http-client

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| nodejs/undici | 98.6 / 922.6 (n=100+, none=50) | 0.4 / 71.6 (n=100+, none=26) | 10.6 / 735.1 (n=356)<br>completed 9.1/744.3 n=330; not_planned 34/184.5 n=24; other n=2 | 0.85 (1130/1336) | 74 (rel) | 2026-12-04 | 3 (886 commits, 153 authors) | 7.5 (M:10 CR:8 V:1 SP:10 C:10) | branch main, 207 open issues |
| sindresorhus/ky | 3.6 / 12.3 (n=28, none=6) | 10 / 92.2 (n=43, none=12) | 23.2 / 1691.7 (n=57)<br>completed 136.8/1932.8 n=40; not_planned 10.8/849.9 n=16; other n=1 | 1.16 (50/43) | 9 (rel) | 2026-12-09 | 1 (176 commits, 11 authors) | not scanned | branch main, 0 open issues |
| sindresorhus/got | 5.7 / 201.3 (n=25, none=9) | 14.6 / 73.2 (n=18, none=9) | 1.5 / 627 (n=29)<br>completed 1.6/1127.1 n=23; not_planned 0.2/28 n=6 | 1 (18/18) | 16 (rel) | 2026-12-13 | 1 (181 commits, 3 authors) | 5.4 (M:10 CR:0 V:n/a SP:9 C:n/a) | branch main, 1 open issues |
| connor4312/cockatiel | 105.6 / 171 (n=6, none=4) | 10.3 / 675.8 (n=21, none=10) | 87.3 / 1070.8 (n=9)<br>completed 87.3/1070.8 n=9 | 1.48 (31/21) | 0 (tags) | 2020-09-25 (latest tag commit 2024-07-22) | 1 (44 commits, 10 authors) | 4.5 (M:10 CR:5 V:n/a SP:0 C:n/a) | branch master, 3 open issues |
| hashicorp/go-retryablehttp | - / - (n=1, none=1) | 246.1 / 369.7 (n=31, none=29) | - / - (n=0) | 0.32 (10/31) | 0 (tags) | none (latest tag commit 2025-06-18) | 2 (3 commits, 3 authors) | 5.7 (M:1 CR:10 V:n/a SP:10 C:n/a) | branch main, 51 open issues |
| failsafe-go/failsafe-go | 1012.1 / 1204.5 (n=8, none=4) | 12.9 / 1518.6 (n=20, none=15) | 126 / 185.7 (n=6)<br>completed 126/185.7 n=6 | 0.6 (12/20) | 5 (rel) | 2026-09-30 | 1 (35 commits, 4 authors) | 3.8 (M:10 CR:0 V:n/a SP:0 C:n/a) | branch main, 23 open issues |

### webhooks

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| standard-webhooks/standard-webhooks | 44.5 / 2925.1 (n=32, none=9) | 15.4 / 835.6 (n=100+, none=56) | 108.1 / 972.3 (n=35)<br>completed 110.2/977.6 n=34; not_planned 0.9/0.9 n=1 | 1.06 (122/115) | 7 (rel) | 2026-12-04 | 1 (81 commits, 20 authors) | 5.5 (M:10 CR:7 V:n/a SP:0 C:n/a) | branch main, 28 open issues |
| svix/svix-webhooks | 35.4 / 1006.8 (n=46, none=18) | 4.3 / 124.2 (n=100+, none=7) | 9.5 / 1104.7 (n=54)<br>completed 11/1139.4 n=49; not_planned 2.4/575.6 n=5 | 0.96 (678/707) | 54 (rel) | 2026-12-15 | 2 (851 commits, 44 authors) | 6.4 (M:10 CR:10 V:n/a SP:10 C:n/a) | branch main, 32 open issues |

### mcp

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| modelcontextprotocol/typescript-sdk | 9.8 / 130.7 (n=100+, none=16) | 45.8 / 172.5 (n=100+, none=77) | 52.6 / 409.1 (n=312)<br>completed 68.2/442.6 n=245; not_planned 10.9/223.2 n=55; other n=12 | 0.75 (1160/1552) | 141 (rel) | 2026-12-17 | 3 (418 commits, 73 authors) | not scanned | branch main, 336 open issues |
| modelcontextprotocol/go-sdk | 14.3 / 119 (n=100+, none=37) | 4.1 / 48.7 (n=100+, none=21) | 4.8 / 132.1 (n=322)<br>completed 4.7/127.1 n=310; not_planned 21.8/133.2 n=11; other n=1 | 0.92 (525/569) | 22 (rel) | 2026-12-07 | 6 (421 commits, 128 authors) | 9.4 (M:10 CR:10 V:9 SP:10 C:10) | branch main, 42 open issues |
| mark3labs/mcp-go | 59.7 / 310.5 (n=100+, none=92) | 0.1 / 135.7 (n=100+, none=34) | 3.5 / 31.1 (n=254)<br>completed 3.5/31.2 n=252; not_planned 0/0 n=2 | 0.93 (504/543) | 36 (rel) | 2026-12-16 | 15 (427 commits, 168 authors) | not scanned | branch main, 27 open issues |

### validation

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| colinhacks/zod | 33.6 / 194 (n=100+, none=42) | 31.2 / 1176.9 (n=100+, none=93) | 62 / 829 (n=466)<br>completed 39.9/926.4 n=341; not_planned 103.2/519.2 n=123; other n=2 | 1.07 (840/784) | 24 (rel) | 2026-10-12 | 1 (578 commits, 125 authors) | 5.5 (M:10 CR:0 V:n/a SP:10 C:n/a) | branch main, 144 open issues |
| open-circle/valibot | 71 / 687.1 (n=85, none=33) | 120.8 / 474.5 (n=100+, none=75) | 106.7 / 334 (n=68)<br>completed 81.2/344.1 n=60; not_planned 176.4/213.3 n=8 | 0.74 (265/356) | 16 (rel) | 2026-12-04 | 1 (416 commits, 85 authors) | not scanned | branch main, 95 open issues |
| sinclairzx81/typebox | 6 / 492.2 (n=77, none=6) | 38.4 / 616.6 (n=100+, none=74) | 0.8 / 91.4 (n=82)<br>completed 0.9/91.7 n=81; not_planned 0/0 n=1 | 0.94 (161/171) | 126 (tags) | none (latest tag commit 2026-12-17) | 1 (203 commits, 10 authors) | 5.1 (M:10 CR:1 V:n/a SP:10 C:n/a) | branch main, 2 open issues |
| typestack/class-validator | 595 / 2472.6 (n=23, none=17) | 187.1 / 1514.4 (n=31, none=25) | 1048.6 / 2568.2 (n=21)<br>completed 1293.1/2609.5 n=19; not_planned 45.4/81.7 n=2 | 1.06 (33/31) | 3 (rel) | 2026-02-26 | 2 (11 commits, 6 authors) | 4.7 (M:0 CR:5 V:n/a SP:0 C:n/a) | branch develop, 284 open issues |
| go-playground/validator | 33 / 558.2 (n=32, none=18) | 0 / 37.3 (n=100+, none=16) | 56.2 / 1758.4 (n=37)<br>completed 56.2/1758.4 n=37 | 0.66 (124/187) | 7 (rel) | 2026-11-02 | 9 (95 commits, 56 authors) | 5.3 (M:10 CR:9 V:n/a SP:0 C:n/a) | branch master, 242 open issues |
| go-ozzo/ozzo-validation | 183.6 / 1591.1 (n=7, none=4) | 179.1 / 961 (n=39, none=14) | 1656.9 / 2238.7 (n=44)<br>completed 1644.2/2142.3 n=36; not_planned 2031.8/2505.3 n=8 | 1.39 (54/39) | 6 (rel) | 2026-12-18 | 1 (109 commits, 16 authors) | 5.9 (M:10 CR:8 V:n/a SP:10 C:n/a) | branch master, 5 open issues |

### auth

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| panva/jose | 2.1 / 7.5 (n=8, none=3) | 0.7 / 1498.5 (n=57, none=50) | 0.1 / 1.1 (n=8)<br>completed 0.1/1.2 n=7; not_planned 0.1/0.1 n=1 | 0.95 (54/57) | 22 (rel) | 2026-12-08 | 1 (300 commits, 7 authors) | 8.1 (M:10 CR:0 V:n/a SP:10 C:n/a) | branch main, 0 open issues |
| golang-jwt/jwt | 7.8 / 299 (n=15, none=7) | 35.6 / 1662.3 (n=77, none=35) | 83 / 686.2 (n=9)<br>completed 137.2/687.4 n=8; not_planned 22.1/22.1 n=1 | 0.78 (60/77) | 2 (rel) | 2026-11-30 | 2 (24 commits, 9 authors) | 8.1 (M:10 CR:6 V:n/a SP:10 C:n/a) | branch main, 32 open issues |
| lestrrat-go/jwx | 9.5 / 26.2 (n=30, none=9) | 33.9 / 184.1 (n=100+, none=96) | 0.8 / 255.1 (n=37)<br>completed 0.7/299.2 n=35; not_planned 11.5/19.6 n=2 | 0.99 (937/947) | 20 (rel) | 2026-12-05 | 1 (770 commits, 7 authors) | 5.8 (M:10 CR:0 V:n/a SP:10 C:n/a) | branch develop/v4, 1 open issues |
| better-auth/better-auth | 15.7 / 131.7 (n=100+, none=49) | 5 / 25.6 (n=100+, none=72, 2 excl) | 20.1 / 180.5 (n=1603)<br>completed 10.6/126.9 n=1203; not_planned 103/266 n=360; other n=40 | 0.93 (4342/4673) | 158 (rel) | 2026-12-18 | 2 (2909 commits, 387 authors) | not scanned | branch main, 446 open issues |

### error-handling

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| supermacro/neverthrow | 375.7 / 656.1 (n=16, none=13) | 283.5 / 774.4 (n=16, none=12) | 169.2 / 198.7 (n=6)<br>completed 173.2/202.1 n=5; not_planned 1.3/1.3 n=1 | 0.06 (1/16) | 0 (tags) | 2025-02-21 (latest tag commit 2025-02-21) | 1 (2 commits, 2 authors) | 4.2 (M:0 CR:10 V:n/a SP:0 C:n/a) | branch master, 55 open issues |
| Effect-TS/effect | 7.2 / 40.7 (n=100+, none=95) | 4 / 25.7 (n=100+, none=94) | 1.1 / 471.6 (n=1855)<br>completed 0.9/482.3 n=1704; not_planned 128/459.9 n=150; other n=1 | 0.93 (4072/4389) | 1460 (rel) | 2026-12-06 | 3 (4601 commits, 343 authors) | not scanned | branch main, 179 open issues |

### frontend

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| remix-run/react-router | 44.5 / 1146.6 (n=100+, none=67) | 4.1 / 31.4 (n=100+, none=87) | 17.7 / 476.8 (n=247)<br>completed 19.8/394.3 n=187; not_planned 27.7/584.9 n=49; other n=11 | 0.91 (834/919) | 36 (rel) | 2026-12-16 | 2 (910 commits, 149 authors) | 5.9 (M:10 CR:3 V:n/a SP:10 C:n/a) | branch main, 82 open issues |
| TanStack/router | 9.8 / 518.1 (n=100+, none=63) | 7.3 / 18 (n=100+, none=96) | 27.8 / 444 (n=583)<br>completed 28.3/444.9 n=559; not_planned 0.3/70.8 n=12; other n=12 | 0.78 (1712/2199) | 1841 (rel) | 2026-12-05 | 3 (1349 commits, 137 authors) | not scanned | branch main, 375 open issues |
| TanStack/query | 28.2 / 450.8 (n=100+, none=46) | 13.2 / 78.4 (n=100+, none=84, 1 excl) | 22.5 / 599.2 (n=216)<br>completed 24.4/594.2 n=166; not_planned 18.9/617.5 n=43; other n=7 | 0.94 (2381/2529) | 2011 (rel) | 2026-12-18 | 1 (1951 commits, 179 authors) | not scanned | branch main, 46 open issues |
| shadcn-ui/ui | 20.8 / 355.8 (n=100+, none=68) | 5.6 / 40.6 (n=100+, none=76) | 389 / 587.6 (n=981)<br>completed 8.4/349.4 n=210; not_planned 411.4/622 n=768; other n=3 | 0.79 (2470/3130) | 79 (rel) | 2026-12-04 | 1 (1531 commits, 262 authors) | not scanned | branch main, 728 open issues |
| vitejs/vite | 13.5 / 171.5 (n=100+, none=42) | 14.9 / 44.3 (n=100+, none=74) | 6.1 / 607 (n=694)<br>completed 9.5/649 n=523; not_planned 2.5/487.1 n=101; other n=70 | 0.86 (1880/2179) | 113 (rel) | 2026-12-15 | 3 (1269 commits, 231 authors) | 6.8 (M:10 CR:8 V:n/a SP:10 C:n/a) | branch main, 509 open issues |
| openapi-ts/openapi-typescript | 373.8 / 2216 (n=46, none=24) | 310.1 / 3754 (n=100+, none=88) | 60.7 / 356.7 (n=12)<br>completed 99.3/359 n=11; other n=1 | 0.93 (256/276) | 9 (rel) | 2026-02-11 | 1 (183 commits, 23 authors) | not scanned | branch main, 210 open issues |
| orval-labs/orval | 5.1 / 135.5 (n=100+, none=70) | 2.2 / 14.5 (n=100+, none=14, 1 excl) | 3.1 / 532.3 (n=882)<br>completed 2.5/319.3 n=808; not_planned 538.1/1127.9 n=72; other n=2 | 1 (1416/1412) | 77 (rel) | 2026-12-17 | 9 (1330 commits, 202 authors) | not scanned | branch master, 15 open issues |

### testing

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| vitest-dev/vitest | 10.4 / 175.8 (n=100+, none=36) | 18.9 / 100.5 (n=100+, none=54) | 10 / 508.4 (n=818)<br>completed 10.8/502.2 n=691; not_planned 6.3/665.2 n=103; other n=24 | 1.01 (2008/1986) | 48 (rel) | 2026-12-16 | 2 (1300 commits, 205 authors) | not scanned | branch main, 395 open issues |
| jestjs/jest | 65.9 / 1302.3 (n=100+, none=46) | 53.4 / 592.3 (n=100+, none=83) | 174.2 / 2716.2 (n=171)<br>completed 136.3/2202.1 n=78; not_planned 204.2/2802.5 n=89; other n=4 | 0.76 (412/544) | 7 (rel) | 2026-09-18 | 2 (263 commits, 55 authors) | not scanned | branch main, 157 open issues |
| testcontainers/testcontainers-node | 116.9 / 786.6 (n=95, none=70) | 86.9 / 385.9 (n=100+, none=83) | 32.6 / 538.5 (n=48)<br>completed 31/549.6 n=47; not_planned 130.6/130.6 n=1 | 0.91 (359/393) | 14 (rel) | 2026-12-14 | 2 (264 commits, 25 authors) | 5.5 (M:10 CR:4 V:n/a SP:0 C:n/a) | branch main, 67 open issues |
| testcontainers/testcontainers-go | 45.8 / 1630.8 (n=71, none=45) | 37.2 / 226.5 (n=100+, none=34) | 48.5 / 997.9 (n=47)<br>completed 58.8/998 n=46; not_planned 0/0 n=1 | 0.94 (568/602) | 5 (rel) | 2026-11-05 | 1 (395 commits, 51 authors) | 6.3 (M:10 CR:8 V:0 SP:0 C:10) | branch main, 131 open issues |
| microsoft/playwright | 3.7 / 53.8 (n=100+, none=44) | 1 / 10.1 (n=100+, none=18) | 3.2 / 831.2 (n=2529)<br>completed 2.7/323.4 n=1681; not_planned 8.8/1417.8 n=780; other n=68 | 0.97 (4064/4200) | 18 (rel) | 2026-12-18 | 3 (2988 commits, 182 authors) | 6.5 (M:10 CR:9 V:10 SP:10 C:n/a) | branch main, 19 open issues |
| stretchr/testify | 97.4 / 1187.8 (n=21, none=6) | 13.6 / 438.7 (n=100+, none=66) | 681.2 / 2885.8 (n=29)<br>completed 499.5/3036.8 n=15; not_planned 683.8/2270.4 n=14 | 0.55 (87/157) | 2 (rel) | 2026-08-19 | 2 (48 commits, 16 authors) | 5.6 (M:5 CR:10 V:n/a SP:0 C:n/a) | branch master, 233 open issues |

### monorepo

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| vercel/turborepo | 7.8 / 80.6 (n=100+, none=61) | 0.8 / 13.4 (n=100+, none=91, 1 excl) | 2.5 / 674 (n=467)<br>completed 3/683.9 n=404; not_planned 0.4/424.7 n=57; other n=6 | 0.98 (3628/3687) | 471 (rel) | 2026-12-17 | 1 (3241 commits, 153 authors) | not scanned | branch main, 0 open issues |
| nrwl/nx | 27 / 186.6 (n=100+, none=64) | 5.1 / 138.3 (n=100+, none=31) | 154.9 / 504.8 (n=1207)<br>completed 37.6/342.3 n=737; not_planned 332.5/626.7 n=459; other n=11 | 0.95 (3278/3431) | 199 (rel) | 2026-12-12 | 3 (2733 commits, 223 authors) | 8 (M:10 CR:10 V:n/a SP:10 C:n/a) | branch master, 214 open issues |
| moonrepo/moon | 47.3 / 680.4 (n=100+, none=38) | 16.6 / 142.6 (n=100+, none=76) | 20.9 / 486.8 (n=337)<br>completed 20.4/483.2 n=324; not_planned 35.7/506.7 n=12; other n=1 | 1.01 (315/312) | 67 (rel) | 2026-12-16 | 1 (522 commits, 46 authors) | not scanned | branch master, 60 open issues |
| pnpm/pnpm | 1.7 / 11.6 (n=100+, none=45) | 0.3 / 0.8 (n=100+, none=11) | 67.5 / 1321.1 (n=3565 CAPPED)<br>completed 14.3/1329.9 n=3001; not_planned 787.9/1312 n=546; other n=18 | 0.99 (5873/5926) | 221 (rel) | 2026-12-17 | 1 (5730 commits, 443 authors) | 7.7 (M:10 CR:9 V:n/a SP:10 C:n/a) | branch main, 1 open issues |

### api-docs

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| nestjs/swagger | 28.2 / 631.4 (n=74, none=19) | 12.7 / 46.7 (n=100+, none=88) | 13 / 906.7 (n=113)<br>completed 13/887.9 n=111; not_planned 479.4/860.7 n=2 | 1 (665/662) | 26 (rel) | 2026-11-26 | 2 (904 commits, 70 authors) | 5.2 (M:10 CR:5 V:n/a SP:9 C:n/a) | branch master, 3 open issues |
| swaggo/swag | 299.9 / 1296.7 (n=47, none=34) | 399.8 / 1989.5 (n=82, none=51) | 29.6 / 1146.6 (n=12)<br>completed 29.6/1146.6 n=12 | 0.35 (29/82) | 2 (rel) | 2026-09-13 | 4 (12 commits, 10 authors) | 4.6 (M:5 CR:9 V:n/a SP:0 C:n/a) | branch master, 417 open issues |
| danielgtaylor/huma | 27.1 / 2870.6 (n=77, none=32) | 65.3 / 1719.6 (n=100+, none=61) | 134.2 / 582.6 (n=127)<br>completed 132.3/582.7 n=124; not_planned 553.1/553.1 n=3 | 0.87 (155/179) | 12 (rel) | 2026-11-17 | 3 (140 commits, 50 authors) | 4.8 (M:10 CR:6 V:n/a SP:0 C:n/a) | branch main, 89 open issues |
| honojs/middleware | 31.7 / 430 (n=77, none=33) | 14.6 / 149.6 (n=100+, none=64) | 17.3 / 525.2 (n=66)<br>completed 17.6/542.6 n=62; not_planned 0.1/147.9 n=4 | 0.92 (568/618) | 131 (rel) | 2026-12-17 | 2 (455 commits, 74 authors) | not scanned | branch main, 178 open issues |
| oapi-codegen/oapi-codegen | 28.4 / 480.8 (n=100+, none=52) | 17 / 187.6 (n=100+, none=36) | 834.2 / 1893.8 (n=472)<br>completed 763.1/1898.9 n=377; not_planned 973.6/1721.9 n=93; other n=2 | 1.29 (538/417) | 8 (rel) | 2026-11-21 | 2 (386 commits, 73 authors) | 8 (M:10 CR:7 V:10 SP:10 C:10) | branch main, 196 open issues |
| stoplightio/spectral | 569 / 5397.1 (n=46, none=23) | 15.4 / 442.4 (n=100+, none=18) | 552.6 / 1389.1 (n=65)<br>completed 122.4/1337.9 n=36; not_planned 949.4/993.3 n=14; other n=15 | 0.95 (198/208) | 5 (rel) | 2026-11-06 | 3 (212 commits, 40 authors) | 5 (M:10 CR:7 V:n/a SP:0 C:n/a) | branch develop, 198 open issues |

## Method

Fetch date: 2026-12-19. Window: 2025-12-19 to 2026-12-19, 365 days ending on the run date, UTC. Source of the metric definitions: `docs/research/plan.md` section 0 and `docs/research/orm-methodology.md` section 3 (CHAOSS metrics and OpenSSF Scorecard). Data comes from the GitHub GraphQL API (token from `gh auth token`, never stored) and the public Scorecard API.

1. Time to first response. Sample: the 100 most recent issues, and separately the 100 most recent pull requests, created inside the window (fewer if the repo had fewer). Response: the earliest comment (issues and PRs) or review (PRs) written by someone other than the item's author, excluding bots (login ends in `[bot]` or the actor type is Bot). Only the first 30 comments and first 30 reviews are inspected per item. Reported: median and p90 of hours over items that got a response, `n` = sample size, `none` = items with no response in what was inspected. If an item showed no qualifying response but had more than 30 comments or reviews, it is left out of both counts and shown as `excl`.
2. Issue resolution duration. Issues (not PRs) with `closed` date inside the window, found with GitHub search (`is:issue is:closed closed:A..B`). Duration is closed time minus created time, so it includes old issues that were closed in the window. Reported: median and p90 in days, `n`, and the split by `stateReason` (completed, not_planned; other reasons such as duplicate are counted as `other`). If a search range holds more than 1,000 results the date range is split in halves until each part fits; a range of one day above 1,000 would be marked CAPPED.
3. Change request closure ratio. Number of PRs closed or merged in the window divided by the number of PRs created in the window (both from search counts). The two groups are different PRs, so the ratio can be above 1.
4. Release frequency. Count of non-draft GitHub releases published in the window (pre-releases included, their count is in the JSON). If the count is zero, the number of tags whose commit date is in the window is used and the cell says `tags`. Latest release date is the newest non-draft release ever published, pre-releases included.
5. Contributor absence factor. Commits on the default branch with author date inside the window. Author is the GitHub login, or the commit email when no login is linked (lower-cased). The factor is the smallest number of authors whose commits add up to at least 50% of the commits. Bot commits are not removed. At most 6,000 commits are read.
6. OpenSSF Scorecard. `GET https://api.securityscorecards.dev/projects/github.com/<owner>/<repo>`. Overall score and the five named checks. 404 is recorded as `not scanned`. Scan date is in the JSON.
7. Context: archived flag, default branch, open issue count, and the repo's current name (GraphQL follows GitHub redirects; a different `nameWithOwner` is reported as a rename).

Percentiles use linear interpolation between ranks (the default method of NumPy and Excel PERCENTILE.INC).

API usage for this run: 1576 GraphQL requests sent, 0 REST requests, 89 Scorecard requests, 30 answered from the local cache. GraphQL points used (rate-limit counter before and after): 357. Rate limit remaining after the run: 4629 of 5000. Run time 1651 s.

### Hand check

Checked on 2026-12-19 for `fastify/fastify`, window 2025-12-19 to 2026-12-19, by calling the GitHub REST API (`gh api`) separately from the GraphQL path the script uses:

- Closed issues in window: REST search `is:issue is:closed closed:2025-12-19..2026-12-19` returned 117. The script reported n=117.
- PRs opened and closed or merged in window: REST search returned 816 and 644. The script reported 816 and 644 (ratio 0.789).
- Releases: REST `/releases` (non-draft, published on or after 2025-12-19) gave 35, of which 8 pre-releases. The script reported 35 and 8. REST `/releases/latest` gave v5.12.10 published 2026-12-18. The script reported the same date.
- Absence factor: REST `/commits` on the default branch with the window dates, counted by login or email, gave 405 commits, 130 authors, factor 6. The script reported 405, 130 and 6.
- First response, three newest issues (#7410, #7405, #7402): REST `/issues/<n>/comments` showed no non-author comment on #7410 and #7405, and a comment by another user on #7402 about 4.9 hours after creation. This matches the rule. This was a 3-item spot check, not a full recomputation of the median.
- Scorecard: the raw API response for `fastify/fastify` lists 14 checks. It has no `Vulnerabilities` and no `Contributors` entry, so those two show `n/a`. The other three named checks match the script output (Code-Review 8, Security-Policy 10, Maintained 10).

## Limits

- Sampling caps. First response uses at most the 100 newest issues and 100 newest PRs of the window. On busy repos 100 items may cover only a few weeks, on quiet repos the whole year. The `+` mark shows when the cap was hit.
- No-response items are left out of the median and p90, so the median is of answered items only. A repo that ignores many items can look fast. Read `none` next to it. Items still open with no answer are not given a waiting time.
- Issue resolution only counts issues closed in the window. It is not "how long open issues wait", and long-lived issues closed in the window pull p90 up.
- Closure ratio compares two different sets of PRs. Bot PRs (for example dependency updates) are included in the PR counts and in the PR first-response sample, because only the response author is filtered for bots. Bot-heavy repos can show a different pattern from human-only flow.
- First response by someone other than the author includes any human, such as another user, not only maintainers. GitHub data does not say who is a maintainer without extra permissions.
- Some projects keep discussion outside GitHub issues (Discord, mailing lists, GitHub Discussions), and some run triage bots under a human account. GitHub data cannot see either.
- Monorepos such as nrwl/nx, honojs/middleware, TanStack/router and nestjs releases may publish many package tags or releases, so release counts across repos are not like for like. Tag counts and release counts are different sources and are marked.
- Commit counts depend on the merge style. With squash merging the author is the PR author. With a direct push to the default branch the author is the committer. Bot commits count as authors. A repo whose work happens in several repos (for example redis/node-redis in a monorepo layout) is measured only in the repo named here.
- Absence factor counts commits, not their size or review work, so it shows concentration of commits only.
- Scorecard measures security practice, not code quality or responsiveness. The public API returns the scan stored at the scan date shown in the JSON, not a fresh scan. Not every check appears in each response; a missing check shows `n/a`. Repos with a `not scanned` result have no stored result.
- A rename or a move (for example to a new organisation) is followed, but history before the move is measured only if GitHub kept it with the repo.
- GitHub search rounds day ranges in UTC, so counts can differ from the web UI by items near the window edges.
- This is one run on one day. Numbers change daily.

## Reviewer notes (main session, 2026-12-19)

Checked by hand with `gh api` after the run. These change how to read some cells; the script output above is unchanged.

- `drizzle-team/drizzle-orm`: default branch `main` has 20 commits in the window (confirmed), but work happens on branch `beta`: 1,016 commits by 16 authors, absence factor 2 (two authors hold 717 commits). Read Drizzle's absence factor as 2, not 1, and its activity as high. The script measures only the default branch, so any repo that develops on another branch reads low.
- `kysely-org/kysely`: PR first response shows `none=99` because maintainers open most PRs and merge them with no review comment (5 latest closed PRs: 4 by a maintainer, 1 by dependabot). The metric excludes the author, so self-merged PRs count as "no response". This is a measurement limit, not proof of slow review.
- `gin-gonic/gin`: issue resolution median 2,715 days comes from 73 old issues closed as `not_planned` in the window (a stale clean-up). The `completed` median is 71.5 days.
- Metric limit to fix in a later version: compute absence factor over all branches with commits in the window, and report PR first response for external authors only.
