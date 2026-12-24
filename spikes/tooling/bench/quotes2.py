#!/usr/bin/env python3
"""Second quote pass. Run: python3 -I bench/quotes2.py"""
import re
from pathlib import Path
root = Path(__file__).resolve().parent.parent / "docs-cache"
Q = [
    ("tc-mongo.md", "MongoDBContainer"),
    ("tc-mongo.md", "replica"),
    ("tc-mongo.md", "Replica"),
    ("tcgo-mongo.md", "WithReplicaSet"),
    ("tcgo-mongo.md", "replica set"),
    ("shadcn-vite.md", "--template vite"),
    ("shadcn-vite.md", "Vite"),
    ("pw-webserver.md", "launch a local dev server"),
    ("pw-webserver.md", "reuseExistingServer"),
    ("jest-esm.md", "Jest ships with experimental support for ECMAScript Modules"),
    ("jest-esm.md", "ECMAScript Modules"),
    ("vitest-guide.md", "Vitest"),
    ("gha-cache.md", "experimental"),
    ("gha-cache.md", "GitHub Actions cache"),
    ("docker-bpa.md", "type=gha"),
    ("docker-bpa.md", "ghcr.io"),
    ("ghcr.md", "GITHUB_TOKEN"),
    ("ghcr.md", "ghcr.io"),
    ("ghcr-publish.md", "GITHUB_TOKEN"),
    ("nx-affected2.md", "affected"),
    ("turbo-caching.md", "outputs"),
    ("rr.md", "createBrowserRouter"),
    ("tsr.md", "tanstackRouter"),
    ("ot-ts.md", "maintenance"),
    ("moon-query-lang.mdx", "affected"),
    ("moon-docker.mdx", "COPY ./.moon/docker/"),
    ("moon-project.mdx", "language"),
    ("go-workspaces.md", "go.work"),
]
seen = {}
for f, n in Q:
    t = (root / f).read_text(errors="replace")
    hits = [re.sub(r"<[^>]+>", "", re.sub(r"\s+", " ", l)).strip() for l in t.splitlines() if n in l]
    print(f"[{f}] {n!r}  ({len(hits)} lines)")
    for h in hits[:2]:
        print("   ", h[:330])
    print()
