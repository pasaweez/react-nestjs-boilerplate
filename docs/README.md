# Documentation

These files are the only copy of the documents. People and coding agents edit them here, and the docs site (`apps/docs`) shows them.

| Document | What is in it |
|---|---|
| [Architecture](ARCHITECTURE.md) | Services, flows, where new code goes, security, limits |
| [Context](CONTEXT.md) | The words we use |
| [Spec](SPEC.md) | What each feature does, and the test that proves it |
| [Deployment](DEPLOYMENT.md) | What to change before you deploy, and proxy rules |
| [Releasing](RELEASING.md) | Versions, image names and release steps |
| [Decision records](adr/README.md) | One page for each decision |

## Where a new document goes

First look for a file above that covers the topic, and add to it. Make a new file only when none fits.

```mermaid
flowchart TD
    start([What do you want to write?]) --> why{Why we chose something?}
    why -->|yes| adr[New record in adr/]
    why -->|no| fits{Does a file above cover it?}
    fits -->|yes| edit[Add to that file]
    fits -->|no| page[New page, with a line in the table above]
```

| You write | It goes in |
|---|---|
| What a feature must do | `SPEC.md` |
| A flow, a folder, a limit | `ARCHITECTURE.md` |
| A word with a special meaning here | `CONTEXT.md` |
| Why we chose something | `adr/NNNN-<title>.md`, with a line and the new count in `adr/README.md` |
| Steps to do one job | `guides/<job>.md`. Make the folder with the first guide. |
| Steps for when something breaks | `runbooks/<problem>.md`. Make the folder with the first runbook. |

## How to write

- Plain `.md`, not `.mdx`: GitHub, editors and agents read the same file as the site.
- Put text such as `<name>` in backticks. Without them, a reader does not see it.
- Link to another document with its relative path: `[Spec](SPEC.md)`. A link to a page that does not exist fails `pnpm docs:build`.
- Name a file outside `docs/` in backticks, with its path from the root: `apps/api/src/app.ts`. Do not link to it: the site would publish a copy of that file, or fail.
- Start a warning with `> **Warning:**`. The site shows `> [!WARNING]` as plain text.
- Draw a diagram in a `mermaid` code block.
- Write in English or Thai. เขียนเอกสารเป็นภาษาไทยได้ เพราะช่องค้นหาหาคำที่อยู่กลางประโยคเจอ

## Page templates

A guide:

```md
# <What the reader gets done>

Use this when <situation>. You need <access, tools>.

1. <Step, with the exact command>

Check: <what you see when it worked>
```

A runbook:

```md
# <What is broken, as the reader sees it>

**Signs:** <alert, message or log line>

1. <Step to limit the damage>
2. <Step to fix the cause>

**Check:** <how to know it works again>
```

A decision record ([MADR 4](https://github.com/adr/madr/blob/4.0.0/template/adr-template.md)):

```md
---
status: proposed
date: YYYY-MM-DD
---

# NNNN. <The decision, in one line>

## Context and Problem Statement

## Decision Drivers

## Considered Options

## Decision Outcome

### Consequences

### Confirmation

## Pros and Cons of the Options

## More Information
```
