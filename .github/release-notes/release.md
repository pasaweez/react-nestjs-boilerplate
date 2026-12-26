<!-- One or two sentences: what this release is for. Delete the sections you do not need. -->

> [!WARNING]
> Before 1.0.0, a new minor version (0.1 to 0.2) may break your code. A patch version (0.1.0 to 0.1.1) does not.

<!-- From 1.0.0 on, delete the warning: only a new major version may break things. -->

## Highlights

- <!-- What a user can do now. Not a list of commits: GitHub adds that at the end. -->

## Breaking changes

- <!-- What stops working, who it touches, and what to do. -->

## Upgrade

<!-- The steps in order: settings, migrations, commands. -->

## Known limits

- <!-- What does not work yet. -->

## Images

| Image                        | Digest             |
| ---------------------------- | ------------------ |
| `${IMAGE}-api:${VERSION}`    | `${API_DIGEST}`    |
| `${IMAGE}-events:${VERSION}` | `${EVENTS_DIGEST}` |
| `${IMAGE}-mcp:${VERSION}`    | `${MCP_DIGEST}`    |
| `${IMAGE}-web:${VERSION}`    | `${WEB_DIGEST}`    |

For `linux/amd64` and `linux/arm64`. The web image calls the API on the origin of the page. It is built with an empty `BASE_PATH`.
