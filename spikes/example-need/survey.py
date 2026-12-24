"""Which capabilities do NestJS boilerplates ship? Needs `gh` signed in. Usage: python3 survey.py"""
import base64, json, pathlib, re, subprocess
from concurrent.futures import ThreadPoolExecutor

def gh(path):
    r = subprocess.run(["gh", "api", path], capture_output=True, text=True, timeout=60)
    return json.loads(r.stdout) if r.returncode == 0 else None

DEPS = {
    "rate_limit": r"throttler|rate-limit",
    "cache": r"cache-manager|@nestjs/cache",
    "http_retry_or_breaker": r"axios-retry|cockatiel|opossum|nestjs-resilience",
    "scheduler": r"@nestjs/schedule|node-cron|\"cron\"",
    "queue": r"\"bull\"|bullmq|@nestjs/bull",
    "websocket": r"@nestjs/websockets|socket\.io",
    "mcp": r"modelcontextprotocol|mcp-nest",
}
NAME = re.compile(r"boilerplate|starter|template|skeleton|kit", re.I)

repos = {}
for q in ("nestjs+boilerplate", "nestjs+starter", "nestjs+template"):
    for item in (gh(f"search/repositories?q={q}+in:name,description+archived:false&sort=stars&per_page=50") or {}).get("items", []):
        if NAME.search(item["name"] + " " + (item["description"] or "")):
            repos[item["full_name"]] = item
top = sorted(repos.values(), key=lambda r: -r["stargazers_count"])[:40]

def check(repo):
    name = repo["full_name"]
    tree = gh(f"repos/{name}/git/trees/{repo['default_branch']}?recursive=1")
    if not tree:
        return None
    paths = [t["path"] for t in tree["tree"] if "node_modules/" not in t["path"]]
    text = ""
    for p in [p for p in paths if p.split("/")[-1] == "package.json"][:12]:
        f = gh(f"repos/{name}/contents/{p}")
        if f and f.get("content"):
            text += base64.b64decode(f["content"]).decode("utf8", "replace")
    if "@nestjs/core" not in text:
        return None
    row = {k: bool(re.search(v, text)) for k, v in DEPS.items()}
    row["webhook_file"] = any(re.search(r"webhook", p, re.I) and p.endswith(".ts") for p in paths)
    return {"repo": name, "stars": repo["stargazers_count"], "pushed": repo["pushed_at"][:10], **row}

with ThreadPoolExecutor(6) as pool:
    rows = [r for r in pool.map(check, top) if r]
keys = [*DEPS, "webhook_file"]
result = {"date": "2026-12-24", "repos": len(rows), "with": {k: sum(r[k] for r in rows) for k in keys}, "rows": rows}
pathlib.Path(__file__).with_name("result.json").write_text(json.dumps(result, indent=1) + "\n")
print(json.dumps({k: result[k] for k in ("repos", "with")}, indent=1))
for r in rows:
    print(r["stars"], r["repo"], ",".join(k for k in keys if r[k]))
