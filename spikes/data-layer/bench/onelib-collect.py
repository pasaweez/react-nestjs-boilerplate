#!/usr/bin/env python3
"""Collect the one-library results into results/data-layer-onelib-<date>.json. Run after bench/run-onelib-latency.sh and run-onelib-secondary.sh."""
import json, glob, os, statistics, collections, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results-raw")
OUT = sys.argv[1]
rss = collections.defaultdict(list)
for l in open(f"{R}/onelib-rss.jsonl"):
    d = json.loads(l)["r"]; rss[f'{d["db"]}/{d["cand"]}'].append(d["rssMB"])
cold = {}
for f in sorted(glob.glob(f"{R}/onelib-cold-*.json")):
    s = json.load(open(f))["results"][0]["summary"]["time_wall_clock"]
    cold[os.path.basename(f)[len("onelib-cold-"):-5]] = {"mean_ms": round(s["mean"] * 1000), "median_ms": round(s["median"] * 1000), "sd_ms": round(s["stddev"] * 1000), "n": s["count"]}
out = {"date": "2026-12-20", "note": "interleaved rounds in one process per language; machine shared with other agents, see load_log",
       "latency_ts": json.load(open(f"{R}/summary-onelib-ts.json")), "latency_go": json.load(open(f"{R}/summary-onelib-go.json")),
       "rss_mb_median_of_3": {k: round(statistics.median(v), 1) for k, v in rss.items()}, "rss_mb_all": rss, "cold_start": cold,
       "load_log": open(f"{R}/onelib-load.log").read().splitlines(),
       "versions": {"mikro-orm": "7.2.16", "prisma7": "7.10.1", "prisma6": "6.19.3", "deepkit": "1.1.0 (orm, sqlite, mongo, type, type-compiler)", "typescript_for_deepkit": "6.0.3",
                    "typescript_for_others": "7.1.2", "upper/db": "v4.19.8", "node": "24.20.0", "go": "1.27.5", "mongo": "mongo:7 (7.0.50), 1 node rs0, 2 CPU 2 GB", "sqlite_ts": "better-sqlite3 13.2.0 (deepkit pulls 12.11.1)", "sqlite_go": "mattn/go-sqlite3 v1.14.55 (spike), v1.14.53 (upper/db go.mod)"}}
json.dump(out, open(OUT, "w"), indent=1)
