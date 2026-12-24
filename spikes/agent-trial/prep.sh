#!/usr/bin/env bash
# prep.sh <task> <run>: a fresh copy of main in $TRIAL_DIR (default /tmp/trial), without spikes/ and history.
# DOCS_REF=<commit> takes AGENTS.md and DESIGN.md from that commit.
set -euo pipefail
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
dir="${TRIAL_DIR:-/tmp/trial}/$1-r$2"
[[ -e "$dir" ]] && { echo "exists: $dir" >&2; exit 1; }
mkdir -p "$dir"
git -C "$root" archive "${TRIAL_REF:-main}" | tar -x -C "$dir"
rm -rf "$dir/spikes"
[[ -z "${DOCS_REF:-}" ]] || git -C "$root" archive "$DOCS_REF" AGENTS.md docs/design/DESIGN.md | tar -x -C "$dir"
cd "$dir"
if [[ "$1" == bug ]]; then # The bug, and the test that would point to it.
  python3 -I - <<'P'
import pathlib
def sub(f, a, b):
    p = pathlib.Path('apps/api/src/examples/tasks', f); s = p.read_text(); assert s.count(a) == 1, a; p.write_text(s.replace(a, b))
sub('tasks.service.ts', 'title: input.title ?? current.title', 'title: current.title')
sub('tasks.test.ts', "patch({ title: 'y', status: 'done' })", "patch({ status: 'done' })")
sub('tasks.test.ts', "taskId: id,\n        title: 'y',", "taskId: id,\n        title: 'x',")
P
fi
git init -q && git add -A && git -c user.name=trial -c user.email=trial@example.test commit -qm 'chore: start'
pnpm install --offline --frozen-lockfile >/dev/null && pnpm turbo run generate --ui=stream >/dev/null
echo "$dir"
