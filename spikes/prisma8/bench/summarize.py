#!/usr/bin/env python3
"""Summarise raw latency runs. Usage: summarize.py <lang: ts|go> -> prints markdown tables and writes results-raw/summary-<lang>.json
Per candidate/op/db: median of the 5 per-run medians, min..max of per-run medians (spread), pooled p95/p99, 95% CI of the pooled median
(distribution-free order-statistic interval, ranks n/2 +- 1.96*sqrt(n)/2)."""
import glob, json, math, os, statistics, sys

lang = "ts"
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results-raw")
OPS = ["getById", "listAreas20", "insertQuake", "upsertQuake", "listRecent200", "txUserArea"]

def pct(s, p):
    k = (len(s) - 1) * p
    f, c = math.floor(k), math.ceil(k)
    return s[f] + (s[c] - s[f]) * (k - f)

out = {}
for path in sorted(glob.glob(os.path.join(root, f"latency-*-*.json"))):
    base = os.path.basename(path)[:-5].split("-")
    db, run = base[1], int(base[2])
    d = json.load(open(path))
    for cand, ops in d["samples"].items():
        for op, xs in ops.items():
            out.setdefault(db, {}).setdefault(cand, {}).setdefault(op, []).append(sorted(xs))

summary = {}
for db, cands in out.items():
    for cand, ops in cands.items():
        for op, runs in ops.items():
            meds = [statistics.median(r) for r in runs]
            pooled = sorted(x for r in runs for x in r)
            n = len(pooled)
            lo = pooled[max(0, int(n / 2 - 1.96 * math.sqrt(n) / 2))]
            hi = pooled[min(n - 1, int(n / 2 + 1.96 * math.sqrt(n) / 2))]
            summary.setdefault(db, {}).setdefault(cand, {})[op] = {
                "runs": len(runs), "n": n, "median_us": statistics.median(meds), "run_median_min_us": min(meds), "run_median_max_us": max(meds),
                "p95_us": pct(pooled, .95), "p99_us": pct(pooled, .99), "ci95_low_us": lo, "ci95_high_us": hi,
            }
json.dump(summary, open(os.path.join(root, f"summary-latency.json"), "w"), indent=1)

for db in summary:
    print(f"\n### {lang} {db}: median us (run-median min..max) | p95 | p99\n")
    print("| candidate | " + " | ".join(OPS) + " |")
    print("|---|" + "---|" * len(OPS))
    for cand in summary[db]:
        row = []
        for op in OPS:
            s = summary[db][cand][op]
            row.append(f"{s['median_us']:.0f} ({s['run_median_min_us']:.0f}..{s['run_median_max_us']:.0f}) / {s['p95_us']:.0f} / {s['p99_us']:.0f}")
        print(f"| {cand} | " + " | ".join(row) + " |")

# ratio of per-run medians within the same run (candidate / prisma8), median over the 5 runs
import glob as g
ratios = {}
for path in sorted(g.glob(os.path.join(root, "latency-*-*.json"))):
    base = os.path.basename(path)[:-5].split("-"); db = base[1]
    d = json.load(open(path))
    for op in OPS:
        ref = statistics.median(d["samples"]["prisma8"][op])
        for cand in d["samples"]:
            ratios.setdefault(db, {}).setdefault(op, {}).setdefault(cand, []).append(statistics.median(d["samples"][cand][op]) / ref)
rs = {db: {op: {c: {"median_ratio_to_prisma8": statistics.median(v), "min": min(v), "max": max(v)} for c, v in cs.items()} for op, cs in ops.items()} for db, ops in ratios.items()}
json.dump(rs, open(os.path.join(root, "ratios-latency.json"), "w"), indent=1)
for db in rs:
    print(f"\n### {db}: per-run median ratio candidate / prisma8 (median over runs; min..max)\n")
    print("| candidate | " + " | ".join(OPS) + " |"); print("|---|" + "---|" * len(OPS))
    for cand in rs[db][OPS[0]]:
        print(f"| {cand} | " + " | ".join(f"{rs[db][op][cand]['median_ratio_to_prisma8']:.2f} ({rs[db][op][cand]['min']:.2f}..{rs[db][op][cand]['max']:.2f})" for op in OPS) + " |")
