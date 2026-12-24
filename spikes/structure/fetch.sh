#!/bin/bash
# Fetch every source for docs/research/structure.md into raw/ (gitignored) as plain text.
# Usage: bash fetch.sh   (needs curl, gh, python3). No installs, no builds.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; RAW="$HERE/raw"; mkdir -p "$RAW"
html() { # name url
  curl -sL -m 60 -A "Mozilla/5.0" -o "$RAW/$1.html" -w "$1 %{http_code}\n" "$2"
  python3 -I "$HERE/html2txt.py" "$RAW/$1.html" "$RAW/$1.txt"
}
html go-layout https://go.dev/doc/modules/layout
html go-workspaces-tutorial https://go.dev/doc/tutorial/workspaces
html go-modref https://go.dev/ref/mod
html react-legacy-structure https://legacy.reactjs.org/docs/faq-structure.html
html vite-guide https://vite.dev/guide/
html nx-folder-structure https://nx.dev/docs/concepts/decisions/folder-structure
html pnpm-workspaces https://pnpm.io/workspaces
html turbo-structuring https://turborepo.com/docs/crafting-your-repository/structuring-a-repository
html turbo-docker https://turborepo.com/docs/guides/tools/docker
html claude-memory https://code.claude.com/docs/en/memory
html claude-large-codebases https://code.claude.com/docs/en/large-codebases
html claude-best-practices https://code.claude.com/docs/en/best-practices
html agents-md https://agents.md/
html nest-modules https://docs.nestjs.com/modules
html nest-monorepo https://docs.nestjs.com/cli/monorepo
html nest-testing https://docs.nestjs.com/fundamentals/testing
html fsd-overview https://feature-sliced.design/docs/get-started/overview
html bogard-vsa https://www.jimmybogard.com/vertical-slice-architecture/
html benbjohnson-layout https://www.gobeyond.dev/standard-package-layout/
curl -sL -o "$RAW/bulletproof-structure.txt" https://raw.githubusercontent.com/alan2207/bulletproof-react/master/docs/project-structure.md
curl -sL -o "$RAW/bulletproof-readme.txt" https://raw.githubusercontent.com/alan2207/bulletproof-react/master/README.md
gh api repos/golang-standards/project-layout/readme --jq .content | base64 -d > "$RAW/gostd-readme.txt"
gh api repos/golang-standards/project-layout/issues/117 --jq '"AUTHOR "+.user.login+" "+.created_at+"\n"+.body' > "$RAW/gostd-issue117.txt"
gh api repos/golang-standards/project-layout/issues/117/comments --paginate --jq '.[] | select(.user.login=="rakyll" or .user.login=="ianlancetaylor") | "AUTHOR "+.user.login+" "+.created_at+"\n"+.body+"\n"' >> "$RAW/gostd-issue117.txt"
cp "$HERE/../../../docs/research/data-layer.md" "$RAW/data-layer-report.txt"
echo done
