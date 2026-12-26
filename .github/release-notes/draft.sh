#!/usr/bin/env bash
# Opens a draft GitHub release for $TAG from rc.md or release.md, with the digests of the images.
# DRY_RUN=1 prints the notes and the options instead.
set -euo pipefail
cd "$(dirname "$0")"

export VERSION="${TAG#v}"
export IMAGE="ghcr.io/${GITHUB_REPOSITORY,,}" # image names are lowercase
digest() { docker buildx imagetools inspect "$IMAGE-$1:$VERSION" --format '{{printf "%s" .Manifest.Digest}}'; }
if [[ -n "${DRY_RUN:-}" ]]; then
  digest() { echo 'sha256:dry-run'; }
else
  docker login ghcr.io --username "$GITHUB_ACTOR" --password-stdin <<<"$GH_TOKEN"
fi
API_DIGEST="$(digest api)"
EVENTS_DIGEST="$(digest events)"
MCP_DIGEST="$(digest mcp)"
WEB_DIGEST="$(digest web)"
export API_DIGEST EVENTS_DIGEST MCP_DIGEST WEB_DIGEST

options=(--draft --verify-tag --title "$TAG" --generate-notes)
template=release.md
# An rc lists the changes since the tag before it, a release those since the last release.
previous=(--match 'v*')
if [[ "$VERSION" == *-* ]]; then
  template=rc.md
  options+=(--prerelease)
else
  previous+=(--exclude '*-*')
fi
if start="$(git describe --tags --abbrev=0 "${previous[@]}" "$TAG^" 2>/dev/null)"; then
  options+=(--notes-start-tag "$start")
fi

# shellcheck disable=SC2016 # envsubst reads the names, not the values
notes="$(envsubst '$VERSION $IMAGE $API_DIGEST $EVENTS_DIGEST $MCP_DIGEST $WEB_DIGEST' <"$template")"
if [[ -n "${DRY_RUN:-}" ]]; then
  printf '%s\n' "${options[*]}" "$notes"
else
  if gh release view "$TAG" >/dev/null 2>&1; then
    echo "A release for $TAG exists. Delete the draft first." >&2
    exit 1
  fi
  gh release create "$TAG" "${options[@]}" --notes "$notes"
fi
