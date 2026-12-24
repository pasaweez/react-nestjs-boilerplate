
### ts concurrency: p95/p99 us (median over 5 runs), ops/s ; pool default vs 10

| db | candidate | op | callers | pool default p95/p99 (ops/s) | pool 10 p95/p99 (ops/s) |
|---|---|---|---|---|---|
| mongodb | drizzle | getById | 16 | 1863 / 2883 (15667) | 1943 / 3403 (15449) |
| mongodb | drizzle | getById | 64 | 8143 / 14953 (13490) | 6864 / 8228 (13487) |
| mongodb | drizzle | listRecent200 | 16 | 10883 / 12890 (2662) | 7704 / 9302 (2771) |
| mongodb | drizzle | listRecent200 | 64 | 40377 / 56582 (2430) | 35456 / 37475 (2270) |
| mongodb | kysely | getById | 16 | 1851 / 2849 (15462) | 1678 / 2618 (15877) |
| mongodb | kysely | getById | 64 | 7592 / 13831 (14235) | 6611 / 8368 (14094) |
| mongodb | kysely | listRecent200 | 16 | 11250 / 13557 (2585) | 9472 / 12389 (2671) |
| mongodb | kysely | listRecent200 | 64 | 40642 / 65724 (2233) | 38688 / 47972 (2016) |
| mongodb | mikroorm | getById | 16 | 2767 / 4525 (10632) | 2567 / 4012 (11769) |
| mongodb | mikroorm | getById | 64 | 10186 / 18734 (10808) | 10278 / 13251 (10698) |
| mongodb | mikroorm | listRecent200 | 16 | 15641 / 20336 (1701) | 12736 / 17156 (1637) |
| mongodb | mikroorm | listRecent200 | 64 | 71363 / 118246 (1198) | 59854 / 68874 (1309) |
| mongodb | prisma | getById | 16 | 834 / 1106 (21644) | 824 / 1134 (21776) |
| mongodb | prisma | getById | 64 | 2960 / 3470 (24057) | 2596 / 3072 (27254) |
| mongodb | prisma | listRecent200 | 16 | 11104 / 13881 (2042) | 11836 / 17175 (1938) |
| mongodb | prisma | listRecent200 | 64 | 48506 / 62059 (1772) | 41318 / 47854 (1829) |
| mongodb | typeorm | getById | 16 | 2230 / 4190 (12944) | 2381 / 4360 (12908) |
| mongodb | typeorm | getById | 64 | 9295 / 17359 (11985) | 11059 / 19624 (9547) |
| mongodb | typeorm | listRecent200 | 16 | 12288 / 15919 (2361) | 11859 / 15393 (2417) |
| mongodb | typeorm | listRecent200 | 64 | 42770 / 69918 (2287) | 40212 / 67708 (2258) |
| postgres | drizzle | getById | 16 | 1276 / 3659 (18758) | 1278 / 2126 (18238) |
| postgres | drizzle | getById | 64 | 4730 / 10756 (17795) | 4610 / 10613 (18474) |
| postgres | drizzle | listRecent200 | 16 | 7667 / 7988 (3193) | 7747 / 8223 (3148) |
| postgres | drizzle | listRecent200 | 64 | 23543 / 24401 (3123) | 23411 / 24459 (3099) |
| postgres | kysely | getById | 16 | 1160 / 2023 (21542) | 1096 / 1738 (22154) |
| postgres | kysely | getById | 64 | 4496 / 10086 (19245) | 4137 / 10162 (21248) |
| postgres | kysely | listRecent200 | 16 | 8358 / 10539 (3345) | 9167 / 11422 (3214) |
| postgres | kysely | listRecent200 | 64 | 24577 / 26727 (3161) | 24801 / 25759 (3186) |
| postgres | mikroorm | getById | 16 | 1870 / 3732 (14945) | 1729 / 3334 (15677) |
| postgres | mikroorm | getById | 64 | 7685 / 12727 (15601) | 7650 / 17514 (15523) |
| postgres | mikroorm | listRecent200 | 16 | 10677 / 14915 (1805) | 10589 / 15797 (1783) |
| postgres | mikroorm | listRecent200 | 64 | 43671 / 56218 (1677) | 51067 / 61767 (1685) |
| postgres | prisma | getById | 16 | 1203 / 1970 (23188) | 1286 / 2100 (22489) |
| postgres | prisma | getById | 64 | 3810 / 10487 (23036) | 4089 / 9325 (22862) |
| postgres | prisma | listRecent200 | 16 | 11131 / 14558 (2257) | 9560 / 12727 (2516) |
| postgres | prisma | listRecent200 | 64 | 31741 / 41769 (2461) | 30114 / 37903 (2509) |
| postgres | typeorm | getById | 16 | 1353 / 2850 (20110) | 1807 / 3488 (16020) |
| postgres | typeorm | getById | 64 | 8025 / 15521 (14541) | 9191 / 14399 (13733) |
| postgres | typeorm | listRecent200 | 16 | 10957 / 13957 (2447) | 9849 / 12892 (2485) |
| postgres | typeorm | listRecent200 | 64 | 29616 / 31580 (2563) | 29662 / 31166 (2570) |
| sqlite | drizzle | getById | 16 | 462 / 3607 (36870) | n/a |
| sqlite | drizzle | getById | 64 | 1962 / 4071 (38682) | n/a |
| sqlite | drizzle | listRecent200 | 16 | 3260 / 3410 (5342) | n/a |
| sqlite | drizzle | listRecent200 | 64 | 12615 / 13456 (5329) | n/a |
| sqlite | kysely | getById | 16 | 364 / 1121 (55581) | n/a |
| sqlite | kysely | getById | 64 | 1679 / 2692 (52558) | n/a |
| sqlite | kysely | listRecent200 | 16 | 2177 / 2256 (7957) | n/a |
| sqlite | kysely | listRecent200 | 64 | 8129 / 8427 (8367) | n/a |
| sqlite | mikroorm | getById | 16 | 1153 / 1566 (24333) | n/a |
| sqlite | mikroorm | getById | 64 | 4784 / 5983 (22146) | n/a |
| sqlite | mikroorm | listRecent200 | 16 | 6351 / 7053 (2759) | n/a |
| sqlite | mikroorm | listRecent200 | 64 | 32969 / 42782 (2425) | n/a |
| sqlite | prisma | getById | 16 | 909 / 1552 (41853) | n/a |
| sqlite | prisma | getById | 64 | 3144 / 8002 (30820) | n/a |
| sqlite | prisma | listRecent200 | 16 | 7007 / 7442 (3646) | n/a |
| sqlite | prisma | listRecent200 | 64 | 20744 / 22795 (3587) | n/a |
| sqlite | typeorm | getById | 16 | 349 / 717 (71186) | n/a |
| sqlite | typeorm | getById | 64 | 1482 / 1818 (71595) | n/a |
| sqlite | typeorm | listRecent200 | 16 | 3536 / 4019 (4872) | n/a |
| sqlite | typeorm | listRecent200 | 64 | 15252 / 15612 (4716) | n/a |

### ts RSS MB after 250 warm-up rounds of all 6 ops (median of 3 processes)

| candidate | postgres | sqlite | mongodb |
|---|---|---|---|
| drizzle | 281 | 292 | 283 |
| kysely | 146 | 130 | 117 |
| mikroorm | 172 | 192 | 160 |
| prisma | 206 | 216 | 140 |
| typeorm | 151 | 128 | 234 |

### ts cold start ms (hyperfine, 20 runs, 3 warm-up): mean +- sd [min..max]

| candidate | postgres | sqlite | mongodb |
|---|---|---|---|
| drizzle | 1402 +- 138 [1195..1662] | 1267 +- 72 [1166..1421] | 1290 +- 45 [1220..1408] |
| kysely | 623 +- 54 [543..729] | 586 +- 56 [516..701] | 626 +- 52 [561..763] |
| mikroorm | 821 +- 68 [719..957] | 759 +- 52 [685..857] | 794 +- 48 [732..902] |
| prisma | 652 +- 43 [594..764] | 612 +- 47 [546..701] | 505 +- 25 [454..549] |
| typeorm | 635 +- 36 [560..707] | 582 +- 40 [492..633] | 640 +- 31 [587..710] |

### go concurrency: p95/p99 us (median over 5 runs), ops/s ; pool default vs 10

| db | candidate | op | callers | pool default p95/p99 (ops/s) | pool 10 p95/p99 (ops/s) |
|---|---|---|---|---|---|
| mongodb | bun | getById | 16 | 1218 / 1900 (21442) | 1231 / 1724 (18276) |
| mongodb | bun | getById | 64 | 5400 / 6714 (18243) | 4323 / 5446 (18533) |
| mongodb | bun | listRecent200 | 16 | 9038 / 12096 (2694) | 9660 / 12954 (2659) |
| mongodb | bun | listRecent200 | 64 | 51056 / 116194 (2396) | 29736 / 52676 (2696) |
| mongodb | ent | getById | 16 | 1532 / 2206 (18873) | 1206 / 1559 (18635) |
| mongodb | ent | getById | 64 | 4598 / 6004 (21352) | 4880 / 11553 (17277) |
| mongodb | ent | listRecent200 | 16 | 9567 / 12135 (2722) | 9967 / 14972 (2627) |
| mongodb | ent | listRecent200 | 64 | 48662 / 106408 (2699) | 25813 / 55765 (2820) |
| mongodb | gorm | getById | 16 | 1262 / 2452 (18610) | 1347 / 1699 (17122) |
| mongodb | gorm | getById | 64 | 4443 / 5721 (21989) | 4410 / 5545 (17299) |
| mongodb | gorm | listRecent200 | 16 | 9334 / 11763 (2841) | 10438 / 13416 (2442) |
| mongodb | gorm | listRecent200 | 64 | 65087 / 113086 (2512) | 30017 / 41552 (2782) |
| mongodb | sqlc | getById | 16 | 1317 / 2604 (18510) | 1296 / 1778 (17894) |
| mongodb | sqlc | getById | 64 | 5235 / 6637 (17426) | 3929 / 4651 (18743) |
| mongodb | sqlc | listRecent200 | 16 | 10493 / 13055 (2499) | 9800 / 12250 (2596) |
| mongodb | sqlc | listRecent200 | 64 | 63973 / 121404 (2259) | 27740 / 55425 (2775) |
| postgres | bun | getById | 16 | 6729 / 14798 (8708) | 1293 / 2089 (21691) |
| postgres | bun | getById | 64 | 34869 / 120817 (7501) | 7514 / 18729 (22529) |
| postgres | bun | listRecent200 | 16 | 3356 / 17151 (6556) | 3798 / 5360 (7443) |
| postgres | bun | listRecent200 | 64 | 75005 / 140529 (4424) | 22665 / 32355 (7537) |
| postgres | ent | getById | 16 | 3705 / 87127 (6928) | 1371 / 2601 (20492) |
| postgres | ent | getById | 64 | 114173 / 174977 (4344) | 7032 / 12554 (25209) |
| postgres | ent | listRecent200 | 16 | 3657 / 22362 (5742) | 4049 / 5732 (6848) |
| postgres | ent | listRecent200 | 64 | 72907 / 231978 (4264) | 24437 / 36877 (6764) |
| postgres | gorm | getById | 16 | 3395 / 29012 (6648) | 1234 / 2126 (21889) |
| postgres | gorm | getById | 64 | 124897 / 190754 (3783) | 8223 / 16823 (19948) |
| postgres | gorm | listRecent200 | 16 | 3809 / 40950 (5370) | 4236 / 5967 (6472) |
| postgres | gorm | listRecent200 | 64 | 92256 / 172424 (3591) | 25726 / 37508 (6395) |
| postgres | sqlc | getById | 16 | 858 / 1511 (21402) | 886 / 2174 (22589) |
| postgres | sqlc | getById | 64 | 3215 / 11053 (21320) | 2922 / 12992 (22614) |
| postgres | sqlc | listRecent200 | 16 | 2698 / 3576 (7394) | 2901 / 3694 (7225) |
| postgres | sqlc | listRecent200 | 64 | 11825 / 15678 (6859) | 12068 / 16947 (7039) |
| sqlite | bun | getById | 16 | 792 / 1442 (95612) | 329 / 964 (135802) |
| sqlite | bun | getById | 64 | 924 / 2513 (91193) | 615 / 1003 (158917) |
| sqlite | bun | listRecent200 | 16 | 3016 / 5762 (16991) | 2128 / 3211 (17730) |
| sqlite | bun | listRecent200 | 64 | 10964 / 21329 (15601) | 8780 / 12799 (18263) |
| sqlite | ent | getById | 16 | 826 / 1610 (91280) | 592 / 1104 (107094) |
| sqlite | ent | getById | 64 | 862 / 1794 (91910) | 672 / 1202 (128401) |
| sqlite | ent | listRecent200 | 16 | 3342 / 7076 (14309) | 2387 / 3649 (14526) |
| sqlite | ent | listRecent200 | 64 | 15733 / 36784 (13251) | 11287 / 17144 (14726) |
| sqlite | gorm | getById | 16 | 595 / 1449 (110489) | 400 / 920 (143682) |
| sqlite | gorm | getById | 64 | 945 / 2419 (93276) | 635 / 1246 (156025) |
| sqlite | gorm | listRecent200 | 16 | 3604 / 6941 (13292) | 2909 / 4128 (12184) |
| sqlite | gorm | listRecent200 | 64 | 17943 / 38528 (11639) | 14433 / 22556 (11563) |
| sqlite | sqlc | getById | 16 | 287 / 895 (141256) | 265 / 873 (144278) |
| sqlite | sqlc | getById | 64 | 404 / 1098 (124627) | 482 / 940 (195747) |
| sqlite | sqlc | listRecent200 | 16 | 2529 / 4600 (19093) | 1807 / 2847 (20017) |
| sqlite | sqlc | listRecent200 | 64 | 10711 / 21628 (17981) | 8089 / 12184 (20482) |

### go RSS MB after 250 warm-up rounds of all 6 ops (median of 3 processes)

| candidate | postgres | sqlite | mongodb |
|---|---|---|---|
| bun | 29 | 33 | 32 |
| ent | 31 | 34 | 32 |
| gorm | 32 | 34 | 32 |
| sqlc | 29 | 32 | 32 |

### go cold start ms (hyperfine, 20 runs, 3 warm-up): mean +- sd [min..max]

| candidate | postgres | sqlite | mongodb |
|---|---|---|---|
| bun | 51 +- 8 [46..83] | 40 +- 4 [34..53] | 50 +- 5 [44..60] |
| ent | 59 +- 15 [46..112] | 40 +- 3 [35..50] | 57 +- 22 [42..137] |
| gorm | 59 +- 11 [51..100] | 44 +- 9 [34..77] | 54 +- 7 [44..68] |
| sqlc | 55 +- 6 [46..72] | 39 +- 3 [33..45] | 53 +- 9 [41..80] |

wrote <repo>/results/data-layer-2026-12-19.json
