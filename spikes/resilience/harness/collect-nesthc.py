#!/usr/bin/env python3
"""Adds key "nestjs_http_client" to results/http-client.json (2026-12-20 run, ports 57300-57399, containers hc2-*).
Run: python3 -I spikes/resilience/harness/collect-nesthc.py   (does not touch the other keys)
Inputs: results/http-client-nesthc-*.json, results/http-client-nesthc-probes.jsonl, spikes/repo-health/nesthc-health.json, ts/src/http-nesthc.ts"""
import json, re
from pathlib import Path

R = Path(__file__).resolve().parents[1]
ROOT = R.parents[2]
load = lambda p: json.loads(Path(p).read_text().replace('][', ','))

def summarize(checks):
    out = {}
    for c in checks:
        v = out.setdefault(c["variant"], {"checks": 0, "passed": 0, "failed": [], "detail": {}})
        v["checks"] += 1; v["passed"] += bool(c["pass"])
        d = c.get("detail") or ""
        if not c["pass"]: v["failed"].append({"check": c["scenario"] + ": " + c["name"], "detail": d[:200]})
        if c["scenario"] == "latency-3s" and c["name"].startswith("bounded"): v["detail"]["latency_toxic_ms"] = int(re.search(r"(\d+) ms", d).group(1))
        if c["scenario"] == "redis-restart": v["detail"]["redis_restart_ms"] = int(re.search(r"recovered (\d+)", d).group(1))
        if c["scenario"] == "stampede":
            sf = c["name"].split(":")[0]
            m = re.search(r"upstream=(\d+) allOk=(\w+)", d)
            v["detail"].setdefault("stampede_upstream_calls_" + sf, []).append({"calls": int(m.group(1)), "all_200": m.group(2) == "true", "statuses": d.split("statuses=")[-1]})
    return out

main = summarize(load(R / "results/http-client-nesthc-run.json") + load(R / "results/http-client-nesthc-baseline-rerun.json"))
rerun = [summarize(load(R / f"results/http-client-nesthc-stampede-rerun{i}.json")) for i in (1, 2)]
probes = [json.loads(l) for l in (R / "results/http-client-nesthc-probes.jsonl").read_text().splitlines() if l.startswith("{")]
flags = {m: summarize(load(R / f"results/http-client-nesthc-{m}-only.json")) for m in ("defaults", "timeout")}
flags = {m: {"checks_run": 9, "passed": v["ts-exc-nesthc-ioredis"]["passed"], "failed": [f["check"] for f in v["ts-exc-nesthc-ioredis"]["failed"]]} for m, v in flags.items()}

# client code lines: non-blank, non-comment, non-import lines of http-nesthc.ts, minus the probe-mode scaffolding (mode switch, countOnly)
src = (R / "ts/src/http-nesthc.ts").read_text().split("\n")
keep = lambda l: l.strip() and not l.strip().startswith("//") and not l.startswith("import ")
all_lines = [l for l in src if keep(l)]
scaffold = [l for l in all_lines if "NESTHC_MODE" in l or "countOnly" in l or "mode === " in l or ": mode ===" in l]
options_ternary = [l for l in all_lines if l.lstrip().startswith(": { baseUrl") or l.lstrip().startswith("mode === 'defaults'") or l.lstrip().startswith(": mode ===")]
lines_total = len(all_lines)
lines_clean = lines_total - len(set(scaffold + options_ternary)) + 1  # +1: the one real options line stays as `const options = { ... }`

h = json.loads((ROOT / "spikes/repo-health/nesthc-health.json").read_text())["repos"][0]
out = json.loads((ROOT / "results/http-client.json").read_text())
out["nestjs_http_client"] = {
    "run_date": "2026-12-20", "ports": "57300-57399", "containers": "hc2-redis, hc2-toxiproxy (removed after run)", "node": "24.20.0",
    "versions": {"@nestjs/http-client": "1.0.0 (npm latest 2026-12-20)", "@nestjs/common": "12.7.3", "@nestjs/core": "12.7.3", "@nestjs/testing": "12.x (installed for the probe)", "cockatiel": "4.0.0", "ky": "2.3.0", "toxiproxy_image": "ghcr.io/shopify/toxiproxy:latest (image id 5d3dae09bc18)", "redis_image": "redis:8"},
    "checks_26": main, "stampede_reruns_nesthc_only": rerun,
    "flag_probes_harness_subset_9_checks": flags,
    "library_probes_local_server": probes,
    "client_code_lines": {"http-nesthc.ts non-blank non-comment non-import lines": lines_total, "same without the probe-mode scaffolding": lines_clean,
        "note": "Includes the Nest module, the injectable service, the breaker interceptor, the error mapper, and the bootstrap (NestFactory). Decorators are written as function calls because Node 24 type stripping has no decorator syntax; a real Nest build keeps @Module/@Injectable and has about the same line count."},
    "install_size": {"alone (--omit=peer)": {"node_modules_kb": 308, "packages": 1}, "with npm 11 auto-installed peers (@nestjs/common, @nestjs/core, rxjs, ...)": {"node_modules_kb": 17596, "packages": 23}, "npm_unpacked_bytes": 102902, "runtime_dependencies": "none (peers: @nestjs/common, @nestjs/core, reflect-metadata)"},
    "advisories": {"repo_security_advisories_api": 0, "global_db_npm_affects": 0, "global_db_malware_query": 0, "fetched": "2026-12-20", "calls": ["gh api repos/nestjs/http-client/security-advisories --paginate", "gh api '/advisories?ecosystem=npm&affects=@nestjs/http-client'", "same with &type=malware"]},
    "repo": {"github": "nestjs/http-client", "created": "2026-09-23", "pushed_at": "2026-12-19", "license": "MIT", "stars": 11, "open_issues_api": 1, "open_issue_is": "Dependency Dashboard (renovate)", "releases": ["0.0.2 2026-10-08", "0.0.3 2026-11-06", "1.0.0 2026-12-04"], "commits_total": 91, "commits_by_author": {"renovate[bot]": 70, "kamilmysliwiec": 15, "ssilve1989": 2, "Fcmam5": 2, "ofri-peretz": 1, "mwawacek": 1}, "health_script": h},
}
(ROOT / "results/http-client.json").write_text(json.dumps(out, indent=1))
print("ok", lines_total, lines_clean, {k: (v["passed"], v["checks"]) for k, v in main.items()})
