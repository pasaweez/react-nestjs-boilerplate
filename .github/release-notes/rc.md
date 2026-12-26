> [!WARNING]
> Release candidate: for testing, not for production. `latest` does not point to it.

<!-- One sentence: the version this leads to, and why it needs a test first. -->

## Please test

- <!-- What changed most, and how to check it. -->

## Changed since the last candidate

- <!-- Delete this section in rc.1. -->

## Known problems

- <!-- What must be fixed before the final version. -->

## Images

| Image                        | Digest             |
| ---------------------------- | ------------------ |
| `${IMAGE}-api:${VERSION}`    | `${API_DIGEST}`    |
| `${IMAGE}-events:${VERSION}` | `${EVENTS_DIGEST}` |
| `${IMAGE}-mcp:${VERSION}`    | `${MCP_DIGEST}`    |
| `${IMAGE}-web:${VERSION}`    | `${WEB_DIGEST}`    |

For `linux/amd64` and `linux/arm64`. The web image calls the API on the origin of the page. It is built with an empty `BASE_PATH`.
