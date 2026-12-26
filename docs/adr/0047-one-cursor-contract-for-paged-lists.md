---
status: accepted
date: 2026-12-26
decision-makers: owner
---

# 0047. One cursor contract for paged lists

## Context and Problem Statement

The template showed no way to page a list. A project that starts from it soon has a list with no limit, and each feature would invent its own query, answer and page state. What is the one way to page a list?

## Decision Drivers

* No row is skipped or repeated when rows are added or deleted while a user reads
* A client cannot ask for more rows than a maximum
* A cursor gives no access to another user's rows
* A change from an array to an object breaks clients, so it is better done early

## Considered Options

* A cursor contract
* Page numbers with a total
* Keep the plain array and the limit of 500 tasks

## Decision Outcome

Chosen option: "A cursor contract". It is in `packages/schemas/src/page.ts`, and the tasks example uses it.

* The query has `limit` (1 to 100, default 20) and an optional `cursor`. A bad value or an unknown field is a 400.
* The answer is `{ items, nextCursor }`. `nextCursor` is `null` on the last page.
* The order is `createdAt` descending, then `id` descending.
* A cursor is the base64url of the last row's `createdAt` and `id`. It is a position, not a row, and it is not signed: the owner filter is in every query.

### Consequences

* Good, because rows with the same `createdAt` are neither skipped nor repeated
* Good, because a cursor still works after its row is deleted
* Bad, because there is no jump to page 7 and no total count
* Bad, because a task that moves to done goes to its place by `createdAt`, not to the top of the done list
* Bad, because `GET /v1/tasks` and the MCP tool `list_tasks` changed their answer: this breaks clients

### Confirmation

`apps/api/src/examples/tasks/tasks.test.ts`, "Paged lists", and `apps/web/e2e/examples/paged-tasks.spec.ts`.

## Pros and Cons of the Options

### Page numbers with a total

* Good, because a user can jump to a page
* Bad, because it needs a count query, and rows move between pages when one is added

### Keep the plain array

* Good, because it is the simplest code and enough for the example
* Bad, because a project has no pattern to copy

## More Information

[Google AIP-158](https://google.aip.dev/158) asks for paging from the start.
