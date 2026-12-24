#!/bin/bash
# Runs scripts/repo-health/health.py unchanged on a different repo list (scripts/repo-health/repos.txt is not edited).
D="$(cd "$(dirname "$0")" && pwd)"; R="$(cd "$D/../../../.." && pwd)"
python3 -I - "$@" <<PY
import runpy, sys, pathlib
sys.argv = ["health.py", "--date", "2026-12-20", "--out", "$R/results/onelib-repo-health-2026-12-20.json"]
g = runpy.run_path("$R/scripts/repo-health/health.py", run_name="hp")
g["REPOS"] = pathlib.Path("$D/onelib-repos.txt")
g["main"].__globals__["REPOS"] = pathlib.Path("$D/onelib-repos.txt")
g["main"]()
PY
