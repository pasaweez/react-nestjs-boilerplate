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
| `${SERVER_IMAGE}:${VERSION}` | `${SERVER_DIGEST}` |
| `${WEB_IMAGE}:${VERSION}`    | `${WEB_DIGEST}`    |

For `linux/amd64` and `linux/arm64`. The API address is built into the web image: this one calls an API on `http://localhost:3000`.
