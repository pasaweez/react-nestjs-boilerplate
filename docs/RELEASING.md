# Releasing

One version covers the whole repo. A git tag starts the release; no file holds the version number.

## Names and tags

| Thing          | Form                                           | Example                                                |
| -------------- | ---------------------------------------------- | ------------------------------------------------------ |
| Image          | `ghcr.io/<owner>/<repo>-<part>`                | `ghcr.io/pasaweez/react-nestjs-boilerplate-api`        |
| Git tag        | `vX.Y.Z`, `vX.Y.Z-rc.N`                        | `v0.1.0`, `v0.2.0-rc.1`                                |
| Image tag      | the version without `v`                        | `0.1.0`, `0.2.0-rc.1`                                  |
| Moving tags    | `X.Y` and `latest`, final versions only        | `0.1`, `latest`                                        |

- Parts: `api`, `events` (the command picks events or worker), `mcp` and `web`. Each is built from `apps/<part>/Dockerfile`. Up to 0.4.0 there was one `server` image for api, events, worker and mcp. It gets no new versions.
- There is no `0` tag: any 0.x version may break the one before it. When 1.0.0 comes, add `type=semver,pattern={{major}}` to `release.yml`.
- Never move or reuse a version tag. A bad release gets the next patch version.
- `latest` goes to the last final version that was pushed. So do not release a patch for an older line without changing `release.yml` first.
- The pinned Node image and the pnpm setup are repeated in the Dockerfiles. Change them in all of them together.

## Which version

| Now         | Change                             | Next               |
| ----------- | ---------------------------------- | ------------------ |
| 0.x         | Breaking change                    | minor: 0.1 to 0.2  |
| 0.x         | Feature or fix that breaks nothing | patch: 0.1.0 to 0.1.1 |
| 1.0.0 or up | Breaking change                    | major              |
| 1.0.0 or up | Feature                            | minor              |
| 1.0.0 or up | Fix                                | patch              |

Make an rc first when the release changes the images, the release workflow or a database migration, and before 1.0.0. Other releases need none. Go from rc to final with no other change, or make the next rc.

## Steps

1. Open a pull request that sets the new version in the `VERSION=` commands of `README.md` (and in the `git checkout` line above it) and `compose.images.yaml`. Merge it, and check that CI is green on that `main` commit.
2. Tag it and push that one tag:

   ```sh
   git switch main && git pull --ff-only
   git tag -a v0.1.0 -m v0.1.0 && git push origin v0.1.0
   ```

3. Wait for the `release` workflow. It checks that the tag is on `main` and runs CI on that commit. Then it pushes the four images for amd64 and arm64, and opens a **draft** release from `.github/release-notes/release.md`, or from `rc.md` for an rc. GitHub adds the list of merged pull requests.
4. The first release of a new image: its package on ghcr.io can start private. Check with `docker logout ghcr.io` and a pull. If it is private, open the package, then Package settings, Change visibility, Public. GitHub does not let you make it private again.
5. Run the images: `cp .env.example .env && VERSION=0.1.0 docker compose -f compose.yaml -f compose.images.yaml up --wait`
6. Fill in the draft, delete the empty sections and the comments, and publish it. Check the list of pull requests: for the first final version GitHub may start it at the rc, so set the previous tag by hand or list the changes yourself.

If the tag is not on `main`, the workflow stops before it publishes anything. Only then may you delete the tag and use the version again: `git tag -d v0.1.0 && git push origin :refs/tags/v0.1.0`.

If the workflow fails later, use "Re-run failed jobs", never "Re-run all jobs": that builds again and moves a version tag that is already out. If the code must change, use the next version.

## In your own copy

- The image names follow your repo. Change the names in `compose.images.yaml`.
- The base path is built into the web image. Set the repository variable `BASE_PATH` to yours before you tag. The web app calls the API on the origin of the page.
