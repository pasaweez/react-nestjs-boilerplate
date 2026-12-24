#!/usr/bin/env python3
"""Pulls exact quote lines from docs-cache/ and prints them. Run: python3 -I bench/quotes.py
Each tuple: file, needle. Prints the first matching line (whitespace-normalised) so the sources file can quote it exactly."""
import re, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent / "docs-cache"
Q = [
    ("turbo-docker-guide.md", "It only includes workspaces which"),
    ("turbo-docker-guide.md", "Splitting up **dependencies**"),
    ("turbo-structure.md", "We recommend starting with splitting"),
    ("turbo-go-native.md", "Native Go workspace support is experimental"),
    ("turbo-go-native.md", "Builds use"),
    ("turbo-go.md", "Turborepo can run other language toolchains through scripts"),
    ("turbo-affected.md", "Filter to only packages that are affected"),
    ("turbo-affected.md", "gives `--affected` the history"),
    ("nx-affected.md", "`nx affected` selects and runs only the tasks"),
    ("nx-deploying-node.md", "Pruning generates a standalone"),
    ("nx-deploying-node.md", "Use pruning when:"),
    ("nx-ci-deployment.md", "If your workspace uses TS project references"),
    ("moon-docker.mdx", "adding `.moon/cache`"),
    ("moon-docker.mdx", "Remove extraneous dependencies"),
    ("moon-docker.mdx", "does not provide pre-built binaries for the Alpine target"),
    ("moon-docker.mdx", "which is very important"),
    ("moon-toolchain.mdx", "Run `moon toolchain info go`"),
    ("gha-cache.md", "type=gha"),
    ("gha-cache.md", "mode=max"),
    ("docker-bpa.md", "cache-from"),
    ("go-workspaces.md", "generally inadvisable"),
    ("jest-esm.md", "experimental-vm-modules"),
    ("pw-webserver.md", "webServer"),
    ("shadcn-vite.md", "init"),
    ("tc-mongo.md", "eplica"),
    ("tcgo-mongo.md", "WithReplicaSet"),
    ("ot-fetch.md", "type-safe"),
    ("ot-ts.md", "openapi-typescript"),
    ("vitest-migration.md", "Jest"),
    ("gh-actions-actionlint.md", "actionlint"),
]
for f, n in Q:
    p = root / f
    t = p.read_text(errors="replace")
    hit = None
    for line in t.splitlines():
        if n in line:
            hit = re.sub(r"\s+", " ", line).strip()
            break
    print(f"[{f}] needle={n!r}\n   {hit[:420] if hit else 'NOT FOUND'}\n")
