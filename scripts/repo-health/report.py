#!/usr/bin/env python3
"""Turn results/repo-health-<date>.json into docs/research/repo-health.md. No network, stdlib only.

Run: python3 -I scripts/repo-health/report.py [results/repo-health-YYYY-MM-DD.json]
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
OUT = ROOT / "docs" / "research" / "repo-health.md"


def newest():
    files = sorted((ROOT / "results").glob("repo-health-*.json"))
    if not files:
        sys.exit("no results json found")
    return files[-1]


def err(m):
    return "error" if isinstance(m, dict) and "error" in m else None


def f(x, nd=1):
    if x is None:
        return "-"
    return f"{x:.{nd}f}".rstrip("0").rstrip(".") if nd else str(x)


def ttfr(m):
    if err(m):
        return "error"
    h = m["hours"]
    cap = "+" if m["sample_capped_at_100"] else ""
    trunc = f", {m['n_excluded_truncated']} excl" if m["n_excluded_truncated"] else ""
    return f"{f(h['median'])} / {f(h['p90'])} (n={m['n_sample']}{cap}, none={m['n_no_response']}{trunc})"


def resolution(m):
    if err(m):
        return "error"
    d = m["days"]
    sr = m["by_state_reason"]
    parts = []
    for k in ("completed", "not_planned"):
        if k in sr:
            parts.append(f"{k} {f(sr[k]['days']['median'])}/{f(sr[k]['days']['p90'])} n={sr[k]['n']}")
    other = sum(v["n"] for k, v in sr.items() if k not in ("completed", "not_planned"))
    if other:
        parts.append(f"other n={other}")
    cap = " CAPPED" if m["capped"] else ""
    return f"{f(d['median'])} / {f(d['p90'])} (n={m['n']}{cap})" + ("<br>" + "; ".join(parts) if parts else "")


def closure(m):
    if err(m):
        return "error"
    return f"{f(m['ratio'], 2)} ({m['closed_or_merged']}/{m['opened']})"


def rel(m):
    if err(m):
        return "error", "error"
    src = "rel" if m["source"] == "releases" else "tags"
    latest = m.get("latest_release_date") or "none"
    if src == "tags":
        latest += f" (latest tag commit {m.get('latest_tag_commit_date') or 'none'})"
    return f"{m['count']} ({src})", latest


def absence(m):
    if err(m):
        return "error"
    cap = " CAPPED" if m.get("capped") else ""
    return f"{m['factor']} ({m['commits']} commits, {m['authors']} authors{cap})"


def score(m):
    if m.get("status") != "scanned":
        return m.get("status", "?")
    c = m["checks"]
    short = [("Maintained", "M"), ("Code-Review", "CR"), ("Vulnerabilities", "V"), ("Security-Policy", "SP"), ("Contributors", "C")]
    bits = " ".join(f"{s}:{c[k] if k in c else 'n/a'}" for k, s in short)
    return f"{f(m['overall'])} ({bits})"


def ctxcell(r):
    bits = [f"branch {r['default_branch']}", f"{r['open_issues']} open issues"]
    if r["archived"]:
        bits.insert(0, "ARCHIVED")
    if not r["issues_enabled"]:
        bits.append("issues disabled")
    return ", ".join(bits)


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else newest()
    d = json.loads(src.read_text())
    api = d["api"]
    L = []
    L.append("# Repo health for candidate libraries (measurements only)\n")
    L.append(f"Run date {d['run_date']}. Window {d['window_start']} to {d['window_end']} (365 days, UTC dates, both ends included). "
             f"Script version `{d['script_version']}`. Raw numbers: `results/{src.name}`. Regenerate with "
             "`python3 -I scripts/repo-health/report.py`. This file lists measurements. It makes no recommendation.\n")

    missing = [r for r in d["repos"] if r.get("status") != "ok"]
    renamed = [r for r in d["repos"] if r.get("renamed")]
    L.append("## Name fixes and gaps\n")
    L.append("- Go `net/http` is Go standard library, so it has no repo to measure here.")
    if renamed:
        for r in renamed:
            L.append(f"- Renamed on GitHub: `{r['requested']}` resolves to `{r['resolved']}` (area {r['area']}). Numbers below are for the new name.")
    else:
        L.append("- No repo in the list redirected to a different name.")
    if missing:
        for r in missing:
            L.append(f"- Not found: `{r['requested']}` (area {r['area']}). Not measured.")
    else:
        L.append("- Every repo in the list resolved.")
    arch = [r for r in d["repos"] if r.get("archived")]
    for r in arch:
        L.append(f"- Archived: `{r['resolved']}`.")
    L.append("")

    L.append("## Flags in this run\n")
    flags = []
    for r in d["repos"]:
        if r.get("status") != "ok":
            continue
        nm = r["resolved"]
        for k, v in r.items():
            if isinstance(v, dict) and "error" in v:
                flags.append(f"- `{nm}`: `{k}` failed: {v['error']}")
        ir = r["issue_resolution"]
        if not err(ir) and ir["capped"]:
            flags.append(f"- `{nm}`: issue resolution is CAPPED. At least one single day had more than 1,000 closed issues, "
                         "and GitHub search returns at most 1,000 per query, so n is a lower bound and the median/p90 cover only the issues returned.")
        af = r["absence_factor"]
        if not err(af) and af.get("capped"):
            flags.append(f"- `{nm}`: absence factor read only the newest {af['commits']} of {af['commits_total_reported']} window commits (page cap).")
        rl = r["releases"]
        if not err(rl) and rl["source"] != "releases":
            flags.append(f"- `{nm}`: 0 GitHub releases in the window, so the count is tags: {rl['count']}.")
    L.extend(flags or ["- None."])
    L.append("")

    L.append("## Tables\n")
    L.append("Cell formats: time to first response is `median / p90` in hours, `n` = sample size (`+` means the 100-item cap was hit), "
             "`none` = items with no response (left out of the median and p90). Issue resolution is `median / p90` days. "
             "Closure ratio is closed-or-merged / opened. Absence factor shows commits and distinct authors behind it. "
             "Scorecard is the overall score, then M Maintained, CR Code-Review, V Vulnerabilities, SP Security-Policy, C Contributors "
             "(0 to 10, -1 means the check could not decide, `n/a` means the API response had no such check).\n")
    areas = []
    for r in d["repos"]:
        if r["area"] not in areas:
            areas.append(r["area"])
    for a in areas:
        L.append(f"### {a}\n")
        L.append("| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |")
        L.append("|---|---|---|---|---|---|---|---|---|---|")
        for r in [x for x in d["repos"] if x["area"] == a]:
            if r.get("status") != "ok":
                L.append(f"| {r['requested']} | not found | | | | | | | | |")
                continue
            name = r["resolved"] + (f" (was {r['requested']})" if r["renamed"] else "")
            rc, latest = rel(r["releases"])
            L.append("| " + " | ".join([name, ttfr(r["ttfr_issues"]), ttfr(r["ttfr_prs"]), resolution(r["issue_resolution"]),
                                        closure(r["pr_closure"]), rc, latest, absence(r["absence_factor"]),
                                        score(r["scorecard"]), ctxcell(r)]) + " |")
        L.append("")

    L.append("## Method\n")
    L.append(f"""Fetch date: {d['run_date']}. Window: {d['window_start']} to {d['window_end']}, 365 days ending on the run date, UTC. Source of the metric definitions: `docs/research/plan.md` section 0 and `docs/research/orm-methodology.md` section 3 (CHAOSS metrics and OpenSSF Scorecard). Data comes from the GitHub GraphQL API (token from `gh auth token`, never stored) and the public Scorecard API.

1. Time to first response. Sample: the 100 most recent issues, and separately the 100 most recent pull requests, created inside the window (fewer if the repo had fewer). Response: the earliest comment (issues and PRs) or review (PRs) written by someone other than the item's author, excluding bots (login ends in `[bot]` or the actor type is Bot). Only the first {30} comments and first {30} reviews are inspected per item. Reported: median and p90 of hours over items that got a response, `n` = sample size, `none` = items with no response in what was inspected. If an item showed no qualifying response but had more than 30 comments or reviews, it is left out of both counts and shown as `excl`.
2. Issue resolution duration. Issues (not PRs) with `closed` date inside the window, found with GitHub search (`is:issue is:closed closed:A..B`). Duration is closed time minus created time, so it includes old issues that were closed in the window. Reported: median and p90 in days, `n`, and the split by `stateReason` (completed, not_planned; other reasons such as duplicate are counted as `other`). If a search range holds more than 1,000 results the date range is split in halves until each part fits; a range of one day above 1,000 would be marked CAPPED.
3. Change request closure ratio. Number of PRs closed or merged in the window divided by the number of PRs created in the window (both from search counts). The two groups are different PRs, so the ratio can be above 1.
4. Release frequency. Count of non-draft GitHub releases published in the window (pre-releases included, their count is in the JSON). If the count is zero, the number of tags whose commit date is in the window is used and the cell says `tags`. Latest release date is the newest non-draft release ever published, pre-releases included.
5. Contributor absence factor. Commits on the default branch with author date inside the window. Author is the GitHub login, or the commit email when no login is linked (lower-cased). The factor is the smallest number of authors whose commits add up to at least 50% of the commits. Bot commits are not removed. At most {60 * 100:,} commits are read.
6. OpenSSF Scorecard. `GET https://api.securityscorecards.dev/projects/github.com/<owner>/<repo>`. Overall score and the five named checks. 404 is recorded as `not scanned`. Scan date is in the JSON.
7. Context: archived flag, default branch, open issue count, and the repo's current name (GraphQL follows GitHub redirects; a different `nameWithOwner` is reported as a rename).

Percentiles use linear interpolation between ranks (the default method of NumPy and Excel PERCENTILE.INC).

API usage for this run: {api['graphql_requests_sent']} GraphQL requests sent, {api['rest_requests']} REST requests, {api['scorecard_requests']} Scorecard requests, {api['cache_hits']} answered from the local cache. GraphQL points used (rate-limit counter before and after): {api['graphql_points_used']}. Rate limit remaining after the run: {api['rate_limit_after']['graphql_remaining']} of {api['rate_limit_after']['graphql_limit']}. Run time {api['seconds']} s.
""")
    ver = HERE / "verification.txt"
    L.append("### Hand check\n")
    L.append(ver.read_text().strip() if ver.exists() else "No hand check recorded.")
    L.append("")

    L.append("## Limits\n")
    L.append("""- Sampling caps. First response uses at most the 100 newest issues and 100 newest PRs of the window. On busy repos 100 items may cover only a few weeks, on quiet repos the whole year. The `+` mark shows when the cap was hit.
- No-response items are left out of the median and p90, so the median is of answered items only. A repo that ignores many items can look fast. Read `none` next to it. Items still open with no answer are not given a waiting time.
- Issue resolution only counts issues closed in the window. It is not "how long open issues wait", and long-lived issues closed in the window pull p90 up.
- Closure ratio compares two different sets of PRs. Bot PRs (for example dependency updates) are included in the PR counts and in the PR first-response sample, because only the response author is filtered for bots. Bot-heavy repos can show a different pattern from human-only flow.
- First response by someone other than the author includes any human, such as another user, not only maintainers. GitHub data does not say who is a maintainer without extra permissions.
- Some projects keep discussion outside GitHub issues (Discord, mailing lists, GitHub Discussions), and some run triage bots under a human account. GitHub data cannot see either.
- Monorepos such as nrwl/nx, honojs/middleware, TanStack/router and nestjs releases may publish many package tags or releases, so release counts across repos are not like for like. Tag counts and release counts are different sources and are marked.
- Commit counts depend on the merge style. With squash merging the author is the PR author. With a direct push to the default branch the author is the committer. Bot commits count as authors. A repo whose work happens in several repos (for example redis/node-redis in a monorepo layout) is measured only in the repo named here.
- Absence factor counts commits, not their size or review work, so it shows concentration of commits only.
- Scorecard measures security practice, not code quality or responsiveness. The public API returns the scan stored at the scan date shown in the JSON, not a fresh scan. Not every check appears in each response; a missing check shows `n/a`. Repos with a `not scanned` result have no stored result.
- A rename or a move (for example to a new organisation) is followed, but history before the move is measured only if GitHub kept it with the repo.
- GitHub search rounds day ranges in UTC, so counts can differ from the web UI by items near the window edges.
- This is one run on one day. Numbers change daily.
""")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(L))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
