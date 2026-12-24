# How do monorepos name their images and write releases?

Read on 2026-12-24. `python3 survey.py` needs a signed-in `gh`, takes about 45 s and writes `result.json`.

## Result

**Image names.** 16 of the 41 repos have images for 2 or more parts of the product in their compose files or workflows. Sorted by hand from `result.json`:

| Form | Count | Repos |
|---|---|---|
| `<owner>/<product>-<part>` | 10 | immich, dify, langfuse, plane, karakeep, openstatus, flagsmith, zitadel, lobehub, windmill |
| `<owner>/<repo>/<part>` | 2 | novu, hatchet |
| `<owner>/<part>` | 4 | authentik, penpot, trigger.dev, formbricks |

Some mix forms: openstatus also has bare names on Docker Hub, and trigger.dev and formbricks have one image under the product name.

**Release candidates.** 12 of 39 repos with releases have an rc tag among their last 60. 5 write `-rc.1` (immich, formbricks, netbird, flux, activepieces) and 7 write `-rc1`. 9 of the 12 mark pre-releases on GitHub. We use `-rc.1`: SemVer compares dot-separated numbers as numbers, so `rc.10` comes after `rc.9`.

**Notes.** 16 of 39 have GitHub's "What's Changed" list in more than half of their last releases. 9 of 41 have the config of a changelog or version tool, 10 a `CHANGELOG.md`, and 2 a `.github/release.yml`.

## Rules from the docs

- [SemVer 2.0.0](https://semver.org/): "Major version zero (0.y.z) is for initial development. Anything MAY change at any time." The FAQ says to start at 0.1.0.
- [docker/metadata-action](https://github.com/docker/metadata-action#major-version-zero): for 0.y.z, "Docker tag `0` **should not** be generated". A pre-release gets only its full version.
- [GitHub Packages](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility): a new package is private first, and "Once you make a package public, you cannot make it private again."

## What goes wrong

- A release candidate becomes `latest`. [credebl/platform #1810](https://github.com/credebl/platform/pull/1810) (2026-10-30): every `v*` tag moved `latest` for 19 images, and its compose file pulls `latest`. Fixed before the next rc.
- A moved tag brings other code. In March 2025 the version tags of the GitHub action `tj-actions/changed-files` were moved to a bad commit (CVE-2025-30066). So we pin actions by commit, never move a version tag, and print image digests in the notes.

We found no formal incident report about an rc that became `latest`, only issues and pull requests.

## Limits

- The repos were picked by hand, so the counts are not a sample of GitHub.
- The script reads at most 25 compose and workflow files per repo and finds names by pattern. It misses names built from variables, so 16 is a lower bound, and it keeps some noise, such as test images.
