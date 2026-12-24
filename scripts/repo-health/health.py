#!/usr/bin/env python3
"""Repo-health numbers for every candidate library. Python 3 stdlib only.

Run: python3 -I scripts/repo-health/health.py [--date YYYY-MM-DD] [--only owner/repo ...]
Definitions are in docs/research/repo-health.md (written by report.py).
The GitHub token is read from `gh auth token` at runtime and is never printed or stored.
"""
import argparse
import datetime as dt
import hashlib
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "spikes" / "repo-health" / "raw"
RESULTS = ROOT / "results"
REPOS = Path(__file__).resolve().parent / "repos.txt"
SEARCH_CAP = 1000  # GitHub search returns at most 1000 results per query
MAX_PAGES = 60  # safety cap for paginated lists (commits, releases, tags)
RESP_PAGE = 30  # comments/reviews inspected per issue or PR

STATS = {"graphql": 0, "rest": 0, "scorecard": 0, "cache_hits": 0}
TOKEN = None


# ---------------------------------------------------------------- http
def get_token():
    try:
        r = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        r = None
    if not r or r.returncode != 0 or not r.stdout.strip():
        sys.exit("gh is not logged in. Run `gh auth login` and rerun.")
    return r.stdout.strip()


def http(url, data=None, headers=None, retries=5):
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, data=data, headers=headers or {})
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.status, json.loads(r.read() or b"null")
        except urllib.error.HTTPError as e:
            body = e.read()
            try:
                parsed = json.loads(body)
            except ValueError:
                parsed = None
            if e.code in (502, 503, 504):
                time.sleep(2 * (i + 1))
                last = e.code
                continue
            if e.code in (403, 429):
                if e.headers.get("x-ratelimit-remaining") == "0":
                    sys.exit("GitHub primary rate limit exhausted; resets at epoch "
                             + str(e.headers.get("x-ratelimit-reset")))
                time.sleep(min(int(e.headers.get("Retry-After", "60")), 300))
                last = e.code
                continue
            return e.code, parsed
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            time.sleep(2 * (i + 1))
            last = "network"
    raise RuntimeError(f"request failed after retries: {last}")


def gh_headers():
    return {"Authorization": "bearer " + TOKEN, "User-Agent": "repo-health-script",
            "Accept": "application/vnd.github+json"}


def rest(path):
    STATS["rest"] += 1
    return http("https://api.github.com" + path, headers=gh_headers())


def rate_limit():
    code, d = http("https://api.github.com/rate_limit", headers=gh_headers())  # not counted by GitHub
    g = d["resources"]["graphql"]
    return {"graphql_used": g["used"], "graphql_remaining": g["remaining"], "graphql_limit": g["limit"],
            "core_used": d["resources"]["core"]["used"]}


class Ctx:
    def __init__(self, run_date):
        self.run_date = run_date
        self.start = run_date - dt.timedelta(days=365)
        self.w0 = dt.datetime.combine(self.start, dt.time(0, 0), dt.timezone.utc)
        self.w1 = dt.datetime.combine(run_date + dt.timedelta(days=1), dt.time(0, 0), dt.timezone.utc)
        self.slug = None

    def in_window(self, ts):
        t = parse(ts)
        return self.w0 <= t < self.w1


def parse(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def gql(ctx, query, variables):
    key = hashlib.sha1((str(ctx.run_date) + query + json.dumps(variables, sort_keys=True)).encode()).hexdigest()[:20]
    d = RAW / ctx.slug
    f = d / (key + ".json")
    if f.exists():
        STATS["cache_hits"] += 1
        return json.loads(f.read_text())
    STATS["graphql"] += 1
    body = json.dumps({"query": query, "variables": variables}).encode()
    code, resp = http("https://api.github.com/graphql", data=body, headers=gh_headers())
    if code != 200 or resp is None:
        raise RuntimeError(f"graphql http {code}")
    errs = resp.get("errors") or []
    if errs and not all(e.get("type") == "NOT_FOUND" for e in errs):
        raise RuntimeError("graphql errors: " + "; ".join(str(e.get("message")) for e in errs)[:300])
    d.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(resp))
    return resp


# ------------------------------------------------------------- helpers
def pct(vals, p):
    v = sorted(vals)
    if not v:
        return None
    k = (len(v) - 1) * p
    lo = int(k)
    hi = min(lo + 1, len(v) - 1)
    return v[lo] + (v[hi] - v[lo]) * (k - lo)


def med_p90(vals, nd=2):
    if not vals:
        return {"median": None, "p90": None}
    return {"median": round(pct(vals, 0.5), nd), "p90": round(pct(vals, 0.9), nd)}


def is_bot(a):
    if a is None:
        return False
    return (a.get("login") or "").endswith("[bot]") or a.get("__typename") == "Bot"


def login(a):
    return (a or {}).get("login")


# ------------------------------------------------------------- metrics
Q_CTX = """query($o:String!,$n:String!){repository(owner:$o,name:$n){nameWithOwner isArchived
 hasIssuesEnabled defaultBranchRef{name} issues(states:OPEN){totalCount} pullRequests(states:OPEN){totalCount}}}"""


def context(ctx, owner, name):
    r = gql(ctx, Q_CTX, {"o": owner, "n": name})["data"]["repository"]
    return r


Q_ISSUES = """query($o:String!,$n:String!){repository(owner:$o,name:$n){issues(first:100,orderBy:{field:CREATED_AT,direction:DESC}){nodes{
 number createdAt author{login __typename}
 comments(first:%d){totalCount nodes{createdAt author{login __typename}}}}}}}""" % RESP_PAGE
Q_PRS = """query($o:String!,$n:String!){repository(owner:$o,name:$n){pullRequests(first:100,orderBy:{field:CREATED_AT,direction:DESC}){nodes{
 number createdAt author{login __typename}
 comments(first:%d){totalCount nodes{createdAt author{login __typename}}}
 reviews(first:%d){totalCount nodes{createdAt author{login __typename}}}}}}}""" % (RESP_PAGE, RESP_PAGE)


def ttfr(ctx, owner, name, kind):
    repo = gql(ctx, Q_ISSUES if kind == "issues" else Q_PRS, {"o": owner, "n": name})["data"]["repository"]
    nodes = repo["issues" if kind == "issues" else "pullRequests"]["nodes"]
    sample = [n for n in nodes if ctx.in_window(n["createdAt"])]
    hours, none, trunc = [], 0, 0
    for n in sample:
        t0 = parse(n["createdAt"])
        author = login(n["author"])
        cands, partial = [], False
        for field in ("comments", "reviews"):
            if field not in n:
                continue
            blk = n[field]
            if blk["totalCount"] > len(blk["nodes"]):
                partial = True
            for c in blk["nodes"]:
                a = c["author"]
                if is_bot(a) or (a and login(a) == author and author is not None):
                    continue
                cands.append(parse(c["createdAt"]))
        if cands:
            hours.append(max((min(cands) - t0).total_seconds() / 3600, 0))
        elif partial:
            trunc += 1  # could not see all comments; not counted either way
        else:
            none += 1
    return {"n_sample": len(sample), "n_responded": len(hours), "n_no_response": none,
            "n_excluded_truncated": trunc, "sample_capped_at_100": len(sample) == 100,
            "hours": med_p90(hours, 1)}


Q_SEARCH = """query($q:String!,$c:String){search(query:$q,type:ISSUE,first:100,after:$c){issueCount
 pageInfo{hasNextPage endCursor} nodes{... on Issue{createdAt closedAt stateReason}}}}"""


def search_nodes(ctx, repo, base, field, a, b):
    """All issues matching base with field in [a,b]; split the date range if over the 1000-result cap."""
    q = f"repo:{repo} {base} {field}:{a}..{b}"
    first = gql(ctx, Q_SEARCH, {"q": q, "c": None})["data"]["search"]
    if first["issueCount"] > SEARCH_CAP and a < b:
        mid = a + (b - a) / 2
        mid = dt.date(mid.year, mid.month, mid.day) if isinstance(mid, dt.date) else mid
        left = search_nodes(ctx, repo, base, field, a, mid)
        right = search_nodes(ctx, repo, base, field, mid + dt.timedelta(days=1), b)
        return left[0] + right[0], left[1] or right[1]
    nodes, s, capped = list(first["nodes"]), first, first["issueCount"] > SEARCH_CAP
    cur = None
    while s["pageInfo"]["hasNextPage"] and len(nodes) < SEARCH_CAP:
        cur = s["pageInfo"]["endCursor"]
        s = gql(ctx, Q_SEARCH, {"q": q, "c": cur})["data"]["search"]
        nodes += s["nodes"]
    return nodes, capped


def issue_resolution(ctx, repo):
    nodes, capped = search_nodes(ctx, repo, "is:issue is:closed", "closed", ctx.start, ctx.run_date)
    nodes = [n for n in nodes if n and n.get("closedAt")]
    days = lambda ns: [(parse(n["closedAt"]) - parse(n["createdAt"])).total_seconds() / 86400 for n in ns]
    by = {}
    for n in nodes:
        by.setdefault((n.get("stateReason") or "none").lower(), []).append(n)
    out = {"n": len(nodes), "capped": capped, "days": med_p90(days(nodes)), "by_state_reason": {}}
    for k, ns in sorted(by.items()):
        out["by_state_reason"][k] = {"n": len(ns), "days": med_p90(days(ns))}
    return out


Q_COUNTS = """query($a:String!,$b:String!){opened:search(query:$a,type:ISSUE,first:1){issueCount}
 closed:search(query:$b,type:ISSUE,first:1){issueCount}}"""


def pr_closure(ctx, repo):
    rng = f"{ctx.start}..{ctx.run_date}"
    d = gql(ctx, Q_COUNTS, {"a": f"repo:{repo} is:pr created:{rng}", "b": f"repo:{repo} is:pr closed:{rng}"})["data"]
    o, c = d["opened"]["issueCount"], d["closed"]["issueCount"]
    return {"opened": o, "closed_or_merged": c, "ratio": round(c / o, 3) if o else None}


Q_REL = """query($o:String!,$n:String!,$c:String){repository(owner:$o,name:$n){
 releases(first:100,after:$c,orderBy:{field:CREATED_AT,direction:DESC}){totalCount pageInfo{hasNextPage endCursor}
  nodes{tagName publishedAt isDraft isPrerelease}}}}"""
Q_TAGS = """query($o:String!,$n:String!,$c:String){repository(owner:$o,name:$n){
 refs(refPrefix:"refs/tags/",first:100,after:$c,orderBy:{field:TAG_COMMIT_DATE,direction:DESC}){totalCount pageInfo{hasNextPage endCursor}
  nodes{name target{__typename ... on Commit{committedDate} ... on Tag{target{__typename ... on Commit{committedDate}}}}}}}}"""


def paged(ctx, query, o, n, path):
    cur, nodes, total = None, [], 0
    for _ in range(MAX_PAGES):
        r = gql(ctx, query, {"o": o, "n": n, "c": cur})["data"]["repository"][path]
        total = r["totalCount"]
        nodes += r["nodes"]
        yield r, nodes, total
        if not r["pageInfo"]["hasNextPage"]:
            return
        cur = r["pageInfo"]["endCursor"]


def releases(ctx, o, n):
    rel = []
    for r, nodes, total in paged(ctx, Q_REL, o, n, "releases"):
        rel = [x for x in nodes if not x["isDraft"] and x["publishedAt"]]
        if nodes and nodes[-1]["publishedAt"] and parse(nodes[-1]["publishedAt"]) < ctx.w0:
            break
    inwin = [x for x in rel if ctx.in_window(x["publishedAt"])]
    latest = max(rel, key=lambda x: x["publishedAt"]) if rel else None
    stable = [x for x in rel if not x["isPrerelease"]]
    latest_stable = max(stable, key=lambda x: x["publishedAt"]) if stable else None
    out = {"source": "releases", "count": len(inwin),
           "prereleases_in_count": sum(1 for x in inwin if x["isPrerelease"]),
           "latest_release_date": latest["publishedAt"][:10] if latest else None,
           "latest_release_tag": latest["tagName"] if latest else None,
           "latest_stable_release_date": latest_stable["publishedAt"][:10] if latest_stable else None,
           "total_releases_ever": total if rel or total else 0}
    if not inwin:
        dates = []
        for r, nodes, total in paged(ctx, Q_TAGS, o, n, "refs"):
            dates = []
            for t in nodes:
                tg = t["target"] or {}
                c = tg.get("committedDate") or (tg.get("target") or {}).get("committedDate")
                if c:
                    dates.append(c)
            if dates and parse(min(dates)) < ctx.w0:
                break
        tags_in = [d for d in dates if ctx.in_window(d)]
        out["tags_in_window"] = len(tags_in)
        out["latest_tag_commit_date"] = max(dates)[:10] if dates else None
        out["source"] = "tags (0 releases in window)"
        out["count"] = len(tags_in)
    return out


Q_COMMITS = """query($o:String!,$n:String!,$s:GitTimestamp!,$u:GitTimestamp!,$c:String){repository(owner:$o,name:$n){
 defaultBranchRef{target{... on Commit{history(first:100,since:$s,until:$u,after:$c){totalCount pageInfo{hasNextPage endCursor}
  nodes{author{email user{login}}}}}}}}}"""


def absence_factor(ctx, o, n):
    counts, total, pages = {}, 0, 0
    cur = None
    capped = False
    while True:
        v = {"o": o, "n": n, "s": ctx.w0.strftime("%Y-%m-%dT%H:%M:%SZ"), "u": ctx.w1.strftime("%Y-%m-%dT%H:%M:%SZ"), "c": cur}
        ref = gql(ctx, Q_COMMITS, v)["data"]["repository"]["defaultBranchRef"]
        if not ref or not ref.get("target"):
            return {"error": "no default branch history"}
        h = ref["target"]["history"]
        total_all = h["totalCount"]
        for c in h["nodes"]:
            a = c["author"] or {}
            who = ((a.get("user") or {}).get("login") or a.get("email") or "unknown").lower()
            counts[who] = counts.get(who, 0) + 1
            total += 1
        pages += 1
        if not h["pageInfo"]["hasNextPage"]:
            break
        if pages >= MAX_PAGES:
            capped = True
            break
        cur = h["pageInfo"]["endCursor"]
    ranked = sorted(counts.values(), reverse=True)
    acc, k = 0, 0
    for c in ranked:
        acc += c
        k += 1
        if total and acc * 2 >= total:
            break
    return {"commits": total, "commits_total_reported": total_all, "capped": capped,
            "authors": len(counts), "factor": k if total else None,
            "top_author_share": round(ranked[0] / total, 3) if total else None}


def scorecard(names):
    for nm in names:
        STATS["scorecard"] += 1
        code, d = http(f"https://api.securityscorecards.dev/projects/github.com/{nm}",
                       headers={"User-Agent": "repo-health-script"})
        if code == 200 and d:
            keep = ("Maintained", "Code-Review", "Vulnerabilities", "Security-Policy", "Contributors")
            return {"status": "scanned", "queried": nm, "overall": d.get("score"), "scan_date": d.get("date"),
                    "checks": {c["name"]: c["score"] for c in d.get("checks", []) if c["name"] in keep}}
        if code != 404:
            return {"status": f"error http {code}", "queried": nm}
    return {"status": "not scanned"}


# ----------------------------------------------------------------- main
def measure(ctx, requested, area):
    o, n = requested.split("/")
    ctx.slug = requested.replace("/", "__")
    rec = {"requested": requested, "area": area}
    c = context(ctx, o, n)
    if not c:
        rec["status"] = "not found"
        return rec
    resolved = c["nameWithOwner"]
    ro, rn = resolved.split("/")
    rec.update({"status": "ok", "resolved": resolved, "renamed": resolved.lower() != requested.lower(),
                "archived": c["isArchived"], "default_branch": (c["defaultBranchRef"] or {}).get("name"),
                "open_issues": c["issues"]["totalCount"], "open_prs": c["pullRequests"]["totalCount"],
                "issues_enabled": c["hasIssuesEnabled"]})
    ctx.slug = resolved.replace("/", "__")
    steps = {
        "ttfr_issues": lambda: ttfr(ctx, ro, rn, "issues"),
        "ttfr_prs": lambda: ttfr(ctx, ro, rn, "prs"),
        "issue_resolution": lambda: issue_resolution(ctx, resolved),
        "pr_closure": lambda: pr_closure(ctx, resolved),
        "releases": lambda: releases(ctx, ro, rn),
        "absence_factor": lambda: absence_factor(ctx, ro, rn),
        "scorecard": lambda: scorecard([resolved] + ([requested] if requested.lower() != resolved.lower() else [])),
    }
    for k, f in steps.items():
        try:
            rec[k] = f()
        except Exception as e:  # keep going; record the failure
            rec[k] = {"error": str(e)[:300]}
    return rec


def version():
    h = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    dirty = subprocess.run(["git", "-C", str(ROOT), "status", "--porcelain", "--", "scripts/repo-health"],
                           capture_output=True, text=True).stdout.strip()
    return (h or "nogit") + ("-dirty" if dirty else "")


def main():
    global TOKEN
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", help="run date UTC, default today")
    ap.add_argument("--only", nargs="*", help="owner/repo names to run (matches repos.txt first column)")
    ap.add_argument("--out", help="output json path")
    a = ap.parse_args()
    run_date = dt.date.fromisoformat(a.date) if a.date else dt.datetime.now(dt.timezone.utc).date()
    TOKEN = get_token()
    ctx = Ctx(run_date)
    entries = []
    for line in REPOS.read_text().splitlines():
        if line.strip() and not line.startswith("#"):
            p = line.split("\t")
            entries.append((p[0].strip(), p[1].strip()))
    if a.only:
        want = {x.lower() for x in a.only}
        entries = [e for e in entries if e[0].lower() in want]
    before = rate_limit()
    t0 = time.time()
    results = []
    for i, (repo, area) in enumerate(entries, 1):
        print(f"[{i}/{len(entries)}] {repo}", flush=True)
        results.append(measure(ctx, repo, area))
    after = rate_limit()
    api = {"graphql_requests_sent": STATS["graphql"], "rest_requests": STATS["rest"],
           "scorecard_requests": STATS["scorecard"], "cache_hits": STATS["cache_hits"],
           "rate_limit_before": before, "rate_limit_after": after,
           "graphql_points_used": after["graphql_used"] - before["graphql_used"],
           "seconds": round(time.time() - t0)}
    out = {"run_date": str(run_date), "window_start": str(ctx.start), "window_end": str(run_date),
           "script_version": version(), "api": api, "repos": results}
    path = Path(a.out) if a.out else RESULTS / f"repo-health-{run_date}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, indent=1))
    print("wrote", path)
    print("api calls:", json.dumps({k: v for k, v in api.items() if not k.startswith("rate_limit")}))


if __name__ == "__main__":
    main()
