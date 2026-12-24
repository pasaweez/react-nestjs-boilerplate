#!/usr/bin/env python3
"""Collect the 2026-12-20 http-client numbers into results/http-client.json. Run: python3 -I spikes/resilience/harness/collect-http-client.py
Inputs: results/http-client-*.json (scenario runs), results/raw/*.json (GitHub advisories), bundle-size/out, spikes/repo-health/http-client-health.json"""
import json, re, collections, os
from pathlib import Path

R = Path(__file__).resolve().parents[1]
ROOT = R.parents[2]
load = lambda p: json.loads(Path(p).read_text().replace('][', ','))

out = {"run_date": "2026-12-20", "versions": {
    "node": "24.20.0", "axios": "1.22.0", "axios-retry": "4.5.0", "@nestjs/axios": "12.0.2", "ky": "2.3.0", "cockatiel": "4.0.0",
    "rxjs": "7.8.2", "@nestjs/common": "12.7.3", "esbuild": "0.28.2", "toxiproxy_image": "ghcr.io/shopify/toxiproxy:latest (image id 5d3dae09bc18)", "redis_image": "redis:8"}}

# scenario results
scen = {}
for f in ["http-client-axios-run", "http-client-fetch-ky-rerun"]:
    for c in load(R / f"results/{f}.json"):
        v = scen.setdefault(c["variant"], {"checks": 0, "passed": 0, "failed": [], "detail": {}})
        v["checks"] += 1; v["passed"] += bool(c["pass"])
        if not c["pass"]: v["failed"].append(c["scenario"] + ": " + c["name"])
        d = c.get("detail") or ""
        if c["scenario"] == "latency-3s" and c["name"].startswith("bounded"): v["detail"]["latency_toxic_ms"] = int(re.search(r"(\d+) ms", d).group(1))
        if c["scenario"] == "redis-restart": v["detail"]["redis_restart_ms"] = int(re.search(r"recovered (\d+)", d).group(1))
        if c["scenario"] == "stampede":
            sf = c["name"].split(":")[0]
            m = re.search(r"upstream=(\d+) allOk=(\w+)", d)
            v["detail"].setdefault("stampede_upstream_calls_" + sf, []).append({"calls": int(m.group(1)), "all_200": m.group(2) == "true"})
out["scenarios"] = scen
out["defaults_only_axios"] = {"file": "results/http-client-axios-defaults-only.json",
    "note": "axios 1.22.0 + axios-retry 4.5.0, no timeout and no retryCondition override, exponentialDelay only: latency toxic (3000 ms) returns 200 after 3091 ms with 1 attempt (timeout default 0), 8/9 checks pass"}
out["flag_probes_axios_latency_toxic"] = [
    {"config": "timeout 2000, axios-retry defaults (retryCondition default, shouldResetTimeout false)", "ms": 2142, "attempts": 1, "result": "503 UPSTREAM_TIMEOUT, no retry (ECONNABORTED excluded by default)"},
    {"config": "timeout 2000 + retryCondition that includes timeouts, shouldResetTimeout false", "ms": 2029, "attempts": 1, "result": "503, still 1 attempt: timeout budget is shared by all retries (README: global value)"},
    {"config": "timeout 2000 + retryCondition incl timeouts + shouldResetTimeout true", "ms": 9626, "attempts": 4, "result": "503 after 4 attempts"}]

# code size (non-blank, non-comment lines)
def cnt(lines): return sum(1 for l in lines if l.strip() and not l.strip().startswith("//"))
ex = (R / "ts/src/exceptions.ts").read_text().split("\n")
def block(a, b): return cnt(ex[a - 1:b])
ax = (R / "ts/src/http-axios.ts").read_text().split("\n")
skip = False; ax_clean = []
for l in ax:
    if "AXIOS_DEFAULTS === " in l: skip = True
    if skip:
        if l.strip() == "}": skip = False
        continue
    ax_clean.append(l)
ne = (R / "ts/src/http-nestaxios.ts").read_text().split("\n")
mark = {l: i for i, l in enumerate(ex, 1)}
def find(prefix): return next(i for i, l in enumerate(ex, 1) if l.startswith(prefix))
fetch_a, fetch_b = find("// --- fetch + cockatiel"), find("const fetchCockatiel")
ky_a, ky_b = find("// --- ky:"), find("// --- axios variants") - 1
out["client_code_lines"] = {
    "fetch+cockatiel": block(fetch_a, fetch_b), "ky+cockatiel": block(ky_a, ky_b),
    "axios+axios-retry+cockatiel (http-axios.ts, spike-only defaults block removed)": cnt(ax_clean), "axios, with defaults block": cnt(ax),
    "@nestjs/axios + rxjs retry + cockatiel (http-nestaxios.ts, plus the shared mapAxiosError and retryable from http-axios.ts)": cnt(ne),
    "note": "fetch/ky blocks include their own error mapping; axios files include error mapping in mapAxiosError. Shared errors.ts (typed errors) not counted for any variant."}

# bundle + install
B = R / "bundle-size/out"
def sz(n):
    raw = (B / n).read_bytes(); import gzip
    return {"min_bytes": len(raw), "gzip9_bytes": len(gzip.compress(raw, 9))}
out["bundle_browser_esbuild_minify"] = {"fetch": sz("fetch.min.js"), "ky": sz("ky.min.js"), "axios+axios-retry": sz("axios.min.js"),
    "axios only (no retry code)": sz("axios-only.min.js"), "ky only (no retry config)": sz("ky-only.min.js")}
out["install_size_kb_du_node_modules"] = {"ky@2.3.0": 848, "axios@1.22.0": 4216, "axios+axios-retry@4.5.0": 4292, "cockatiel@4.0.0": 512, "@nestjs/axios@12.0.2 (npm 11 also installs peers @nestjs/common, rxjs)": 19108}
out["packages_in_node_modules"] = {"ky": 1, "axios": 26, "axios+axios-retry": 28, "cockatiel": 1, "@nestjs/axios": 50}
out["npm_unpacked_bytes"] = {"axios@1.22.0": 2301821, "ky@2.3.0": 605752, "axios-retry@4.5.0": 33567, "cockatiel@4.0.0": 262069, "@nestjs/axios@12.0.2": 18197}
out["axios_runtime_deps"] = ["form-data", "follow-redirects", "https-proxy-agent"]

# advisories
rep = load(R / "results/raw/repo-axios_axios.json"); glob = load(R / "results/raw/global-axios.json")
def row(x):
    v = [(vv.get("vulnerable_version_range"), vv.get("first_patched_version") or vv.get("patched_versions")) for vv in x["vulnerabilities"] if (vv.get("package") or {}).get("name") == "axios"]
    return {"ghsa": x["ghsa_id"], "cve": x.get("cve_id"), "published": x["published_at"][:10], "severity": x["severity"], "vulnerable": v[0][0] if v else None, "patched": v[0][1] if v else None, "summary": x["summary"]}
ids = {}
for x in glob + rep: ids.setdefault(x["ghsa_id"], row(x))
rows = sorted(ids.values(), key=lambda r: r["published"])
mal = json.loads((R / "results/raw/global-axios-malware.json").read_text())
out["advisories"] = {"axios": rows, "axios_counts": {"repo_security_advisories_api": len(rep), "global_db_affects_axios": len(glob), "union": len(rows),
    "by_severity": collections.Counter(r["severity"] for r in rows), "by_year": collections.Counter(r["published"][:4] for r in rows)},
    "ky": [], "cockatiel": [], "axios-retry": [], "@nestjs/axios": [], "malware_advisories_axios": [{"ghsa": x["ghsa_id"], "published": x["published_at"][:10], "severity": x["severity"], "summary": x["summary"], "vulnerable": [v["vulnerable_version_range"] for v in x["vulnerabilities"]]} for x in mal],
    "api_calls": ["gh api /repos/{axios/axios,sindresorhus/ky,connor4312/cockatiel,softonic/axios-retry,nestjs/axios}/security-advisories --paginate", "gh api '/advisories?ecosystem=npm&affects=<pkg>&per_page=100' --paginate  for axios, ky, cockatiel, axios-retry, @nestjs/axios", "gh api '/advisories?ecosystem=npm&affects=axios&type=malware'"]}

# repo health
out["repo_health"] = json.loads((ROOT / "spikes/repo-health/http-client-health.json").read_text())
Path(ROOT / "results/http-client.json").write_text(json.dumps(out, indent=1))
print("wrote results/http-client.json", len(rows), "advisories")
