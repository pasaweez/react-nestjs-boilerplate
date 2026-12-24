#!/bin/sh
# Rebuild and make production-like copies outside the repo (no ancestor node_modules).
# Finding: `pnpm deploy --legacy --prod` leaves the workspace needing `pnpm install` (otherwise the next pnpm command aborts, see report).
set -e
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")/.."
corepack pnpm install >/dev/null 2>&1
corepack pnpm turbo run build
for a in api alerts mcp; do rm -rf "$TMPDIR/ts-deploy-$a"; corepack pnpm --filter "@rnb/$a" deploy --legacy --prod "$TMPDIR/ts-deploy-$a" >/dev/null 2>&1; done
corepack pnpm install >/dev/null 2>&1
ls -d "$TMPDIR"/ts-deploy-*
