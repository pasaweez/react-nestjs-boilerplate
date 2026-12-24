"""How do projects with several container images name them, tag them and write releases?

Reads public GitHub data with `gh api`. Needs a signed-in gh. Writes result.json next to this file.
"""
import base64, concurrent.futures as cf, json, pathlib, re, subprocess

# Monorepos that ship 2 or more images of their own. Picked by hand, so this is not a random sample.
REPOS = """immich-app/immich novuhq/novu twentyhq/twenty hoppscotch/hoppscotch langgenius/dify
langfuse/langfuse makeplane/plane goauthentik/authentik hatchet-dev/hatchet triggerdotdev/trigger.dev
formbricks/formbricks Infisical/infisical calcom/cal.com documenso/documenso logto-io/logto
amplication/amplication ToolJet/ToolJet appsmithorg/appsmith flagsmith/flagsmith Unleash/unleash
karakeep-app/karakeep lobehub/lobe-chat netbirdio/netbird argoproj/argo-cd fluxcd/flux2
zitadel/zitadel cloudnative-pg/cloudnative-pg open-telemetry/opentelemetry-demo microservices-demo/microservices-demo
GoogleCloudPlatform/microservices-demo dotnet/eShop activepieces/activepieces windmill-labs/windmill
openstatusHQ/openstatus midday-ai/midday dubinc/dub getsentry/self-hosted chatwoot/chatwoot
outline/outline mattermost/mattermost penpot/penpot""".split()
IMAGE = re.compile(r"(?:ghcr\.io|docker\.io|quay\.io|public\.ecr\.aws)/[\w.\-/${}]+|image:\s*[\"']?([\w.\-]+/[\w.\-/]+)", re.I)


def gh(path):
    r = subprocess.run(["gh", "api", path], capture_output=True, text=True)
    return json.loads(r.stdout) if r.returncode == 0 else None


def survey(repo):
    info = gh(f"repos/{repo}")
    if not info:
        return repo, None
    tree = gh(f"repos/{info['full_name']}/git/trees/{info['default_branch']}?recursive=1") or {"tree": []}
    paths = [t["path"] for t in tree["tree"]]
    files = [p for p in paths if re.search(r"(^|/)(docker-)?compose[^/]*\.ya?ml$", p)
             or (p.startswith(".github/workflows/") and re.search(r"docker|image|release|publish|build", p))][:25]
    owner = info["owner"]["login"].lower()
    images = set()
    for p in files:
        blob = gh(f"repos/{info['full_name']}/contents/{p}")
        if isinstance(blob, dict) and blob.get("content"):
            text = base64.b64decode(blob["content"]).decode(errors="replace")
            for m in IMAGE.finditer(text):
                name = (m.group(1) or m.group(0)).lower().rstrip("/.-")
                if owner.split("-")[0][:5] in name or info["name"].lower()[:5] in name:
                    images.add(name)
    rel = gh(f"repos/{info['full_name']}/releases?per_page=60") or []
    pre = [r["tag_name"] for r in rel if re.search(r"rc", r["tag_name"], re.I)]
    root = set(paths)
    return repo, {
        "stars": info["stargazers_count"],
        "images": sorted(images),
        "latest_release": rel[0]["tag_name"] if rel else None,
        "releases_marked_prerelease": sum(r["prerelease"] for r in rel),
        "rc_tags": pre[:5],
        "auto_notes": sum("## What's Changed" in (r["body"] or "") for r in rel),
        "releases_read": len(rel),
        "changelog_file": any(p.lower() == "changelog.md" for p in root),
        "release_yml": ".github/release.yml" in root or ".github/release.yaml" in root,
        "tools": [t for t, f in {"release-please": "release-please", "changesets": ".changeset/config.json",
                                 "git-cliff": "cliff.toml", "semantic-release": ".releaserc"}.items()
                  if any(f in p for p in root)],
    }


with cf.ThreadPoolExecutor(12) as pool:
    out = dict(pool.map(survey, REPOS))
pathlib.Path(__file__).with_name("result.json").write_text(json.dumps(out, indent=1) + "\n")
for repo, r in out.items():
    print(repo, "MISSING" if not r else json.dumps({k: (v if k != "images" else v[:9]) for k, v in r.items()}))
