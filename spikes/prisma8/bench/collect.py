#!/usr/bin/env python3
"""Collect rss, cold start, concurrency into one summary, print markdown. Writes results-raw/summary-secondary.json"""
import json, glob, os, statistics, collections
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results-raw")
rss = collections.defaultdict(list)
for l in open(f"{R}/rss.jsonl"):
    d = json.loads(l)["r"]; rss[f'{d["db"]}/{d["cand"]}'].append(d["rssMB"])
cold = {}
for f in sorted(glob.glob(f"{R}/cold-*.json")):
    s = json.load(open(f))["results"][0]["summary"]["time_wall_clock"]
    cold[os.path.basename(f)[5:-5]] = {"median_ms": round(s["median"]*1000), "mean_ms": round(s["mean"]*1000), "sd_ms": round(s["stddev"]*1000), "n": s["count"]}
conc = collections.defaultdict(list)
for l in open(f"{R}/conc.jsonl"):
    d = json.loads(l); conc[f'{d["db"]}/{d["op"]}/{d["cand"]}'].append(d)
c2 = {k: {"p50_us": statistics.median(x["p50"] for x in v), "p95_us": statistics.median(x["p95"] for x in v), "p99_us_median": statistics.median(x["p99"] for x in v),
          "p99_us_min": min(x["p99"] for x in v), "p99_us_max": max(x["p99"] for x in v), "ops_per_s_median": statistics.median(x["opsPerSec"] for x in v), "reps": len(v)} for k, v in conc.items()}
out = {"rss_mb_median_of_3": {k: round(statistics.median(v), 1) for k, v in rss.items()}, "rss_all": rss, "cold_start": cold, "concurrency64": c2}
json.dump(out, open(f"{R}/summary-secondary.json", "w"), indent=1)
print("RSS MB (median of 3):", out["rss_mb_median_of_3"])
print("cold ms:", {k: v["median_ms"] for k, v in cold.items()})
for k, v in sorted(c2.items()): print(k, {a: round(b) if isinstance(b, float) else b for a, b in v.items()})
