#!/usr/bin/env python3
"""Merge docker build timings from the run logs (part1 = first run that stopped at rep 4 moon, part2 = rerun with unique touches).
Run: python3 -I bench/summarize_docker.py   Writes results/dockerbuild-merged.json and prints a table."""
import json, re, statistics
from pathlib import Path
R = Path(__file__).resolve().parent.parent / "results"
rows = []
for name in ("dockerbuild-part1.log", "dockerbuild-part2.log"):
    p = R / name
    if not p.exists():
        continue
    for line in p.read_text().splitlines():
        m = re.match(r"(\d+) (\w+) cold (\d+) webchange (\d+) apichange (\d+) load ([\d.]+)", line)
        if m:
            rows.append(dict(part=name[12:17], rep=int(m[1]), tool=m[2], cold=int(m[3]), web=int(m[4]), api=int(m[5]), load=float(m[6])))
out = {}
for tool in ("turbo", "moon", "nx"):
    rs = [r for r in rows if r["tool"] == tool and r["part"] == "part1"]  # part2 ran at load avg 23-33 and is listed separately in "rows"
    out[tool] = {"n": len(rs), "loadAvgAtColdStart": [r["load"] for r in rs]}
    for k in ("cold", "web", "api"):
        v = sorted(r[k] for r in rs)
        out[tool][k] = {"medianS": round(statistics.median(v) / 1000, 1), "minS": round(v[0] / 1000, 1), "maxS": round(v[-1] / 1000, 1), "runsS": [round(r[k] / 1000, 1) for r in rs]}
(R / "dockerbuild-merged.json").write_text(json.dumps({"rows": rows, "summary": out}, indent=1))
for t, o in out.items():
    print(t, "n", o["n"], {k: (o[k]["medianS"], o[k]["minS"], o[k]["maxS"]) for k in ("cold", "web", "api")})
