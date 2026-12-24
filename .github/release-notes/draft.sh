#!/usr/bin/env bash
# Opens a draft GitHub release for $TAG from rc.md or release.md, with the digests of the images.
# DRY_RUN=1 prints the notes and the options instead.
set -euo pipefail
cd "$(dirname "$0")"

export VERSION="${TAG#v}"
repo="${GITHUB_REPOSITORY,,}" # image names are lowercase
export SERVER_IMAGE="ghcr.io/$repo-server" WEB_IMAGE="ghcr.io/$repo-web"
digest() { docker buildx imagetools inspect "$1:$VERSION" --format '{{printf "%s" .Manifest.Digest}}'; }
if [[ -n "${DRY_RUN:-}" ]]; then
  digest() { echo 'sha256:dry-run'; }
else
  docker login ghcr.io --username "$GITHUB_ACTOR" --password-stdin <<<"$GH_TOKEN"
fi
SERVER_DIGEST="$(digest "$SERVER_IMAGE")"
WEB_DIGEST="$(digest "$WEB_IMAGE")"
export SERVER_DIGEST WEB_DIGEST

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
notes="$(envsubst '$VERSION $SERVER_IMAGE $SERVER_DIGEST $WEB_IMAGE $WEB_DIGEST' <"$template")"
if [[ -n "${DRY_RUN:-}" ]]; then
  printf '%s\n' "${options[*]}" "$notes"
else
  if gh release view "$TAG" >/dev/null 2>&1; then
    echo "A release for $TAG exists. Delete the draft first." >&2
    exit 1
  fi
  gh release create "$TAG" "${options[@]}" --notes "$notes"
fi
