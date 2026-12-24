#!/usr/bin/env python3 -I
"""Concurrency, RSS, cold start tables + final results JSON. Usage: summarize2.py <date>"""
import glob, json, os, statistics, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results-raw")
date = sys.argv[1]
res = {"date": date, "latency_ts": json.load(open(f"{root}/summary-ts.json")), "latency_go": json.load(open(f"{root}/summary-go.json")), "conc": {}, "rss": {}, "cold": {}}

for lang in ("ts", "go"):
    rows = [json.loads(l) for l in open(f"{root}/conc-{lang}.jsonl")]
    g = {}
    for r in rows:
        x = r["r"]; g.setdefault((x["db"], x["cand"], x["op"], x["callers"], x["pool"]), []).append(x)
    print(f"\n### {lang} concurrency: p95/p99 us (median over 5 runs), ops/s ; pool default vs 10\n")
    print("| db | candidate | op | callers | pool default p95/p99 (ops/s) | pool 10 p95/p99 (ops/s) |\n|---|---|---|---|---|---|")
    for (db, cand, op, callers, pool), xs in sorted(g.items()):
        if pool != 0: continue
        def cell(k):
            v = g.get(k)
            if not v: return "n/a"
            return f"{statistics.median(a['p95'] for a in v):.0f} / {statistics.median(a['p99'] for a in v):.0f} ({statistics.median(a['opsPerSec'] for a in v):.0f})"
        print(f"| {db} | {cand} | {op} | {callers} | {cell((db,cand,op,callers,0))} | {cell((db,cand,op,callers,10))} |")
        res["conc"].setdefault(lang, {}).setdefault(db, {}).setdefault(cand, {})[f"{op}/{callers}"] = {
            p: {"p95_us": statistics.median(a["p95"] for a in v), "p99_us": statistics.median(a["p99"] for a in v), "p99_min": min(a["p99"] for a in v), "p99_max": max(a["p99"] for a in v), "ops_per_s": statistics.median(a["opsPerSec"] for a in v), "runs": len(v)}
            for p, v in (("default", g.get((db, cand, op, callers, 0))), ("pool10", g.get((db, cand, op, callers, 10)))) if v}

    rr = [json.loads(l)["r"] for l in open(f"{root}/rss-{lang}.jsonl")]
    h = {}
    for x in rr: h.setdefault((x["db"], x["cand"]), []).append(x["rssMB"])
    res["rss"][lang] = {f"{d}/{c}": {"median_mb": statistics.median(v), "min": min(v), "max": max(v)} for (d, c), v in h.items()}

    print(f"\n### {lang} RSS MB after 250 warm-up rounds of all 6 ops (median of 3 processes)\n\n| candidate | postgres | sqlite | mongodb |\n|---|---|---|---|")
    for c in sorted({c for _, c in h}):
        print(f"| {c} | " + " | ".join(f"{statistics.median(h[(d,c)]):.0f}" for d in ("postgres", "sqlite", "mongodb")) + " |")

    print(f"\n### {lang} cold start ms (hyperfine, 20 runs, 3 warm-up): mean +- sd [min..max]\n\n| candidate | postgres | sqlite | mongodb |\n|---|---|---|---|")
    cands = sorted({os.path.basename(p)[:-5].split("-", 3)[3] for p in glob.glob(f"{root}/cold-{lang}-*.json")})
    for c in cands:
        cells = []
        for d in ("postgres", "sqlite", "mongodb"):
            m = json.load(open(f"{root}/cold-{lang}-{d}-{c}.json"))["results"][0]["measurements"]
            t = [x["time_wall_clock"]["value"] for x in m]
            r = {"mean": statistics.mean(t), "stddev": statistics.stdev(t), "min": min(t), "max": max(t), "times": t}
            cells.append(f"{r['mean']*1000:.0f} +- {r['stddev']*1000:.0f} [{r['min']*1000:.0f}..{r['max']*1000:.0f}]")
            res["cold"].setdefault(lang, {})[f"{d}/{c}"] = {"mean_ms": r["mean"] * 1000, "stddev_ms": r["stddev"] * 1000, "min_ms": r["min"] * 1000, "max_ms": r["max"] * 1000, "runs": len(r["times"])}
        print(f"| {c} | " + " | ".join(cells) + " |")

out = os.path.join(root, "..", "..", "..", "..", "results", f"data-layer-{date}.json")
json.dump(res, open(out, "w"), indent=1)
print("\nwrote", os.path.normpath(out))
