---
status: accepted
date: 2026-12-26
decision-makers: owner
---

# 0048. Attachments are files on the api volume

## Context and Problem Statement

The template showed no way to take a file from a user. Uploads are easy to get wrong: no size limit, trust in the name or type from the client, a path built from user input, or a file that others can open. Where do the files of the example go, and how do they come in?

## Decision Drivers

* No new service and no new secret
* A file never stays after a refused or broken upload
* The client decides neither the path nor the type
* A file is never lost because of a wrong setting or an early restore

## Considered Options

* A folder on the volume of `api`
* S3-compatible storage
* Base64 in JSON

## Decision Outcome

Chosen option: "A folder on the volume of `api`". It fits the limit of one `api` process.

* The upload uses the multipart support of `@nestjs/platform-fastify` with `@fastify/multipart`, registered by the module of the example. A storage engine of our own streams to disk and reads the type from the first bytes.
* The file name is a random UUID, also the id of its row, in one flat folder (`ATTACHMENTS_DIR`).
* The row is written after the file is complete. A delete removes the row first, then the file.
* `api` removes no file at start. A clean-up of files with no row would empty the folder when `api` starts with another database, or before a restore is complete. Losing files is worse than keeping one.

### Consequences

* Good, because compose needs no new service
* Bad, because a second `api` process on another host could not read the files
* Bad, because a crash or a stop, during an upload or between the two steps, can leave a file with no row. No route serves it, and nothing removes it
* Bad, because a backup must take the database and the folder together
* Bad, because a proxy in front must allow a body of 6 MB

### Confirmation

`apps/api/src/examples/tasks/attachments.test.ts` and `apps/web/e2e/examples/attachments.spec.ts`.

## Pros and Cons of the Options

### S3-compatible storage

* Good, because it works with more than one `api` process
* Bad, because it adds a service, secrets and a client package

### Base64 in JSON

* Good, because it needs no new package
* Bad, because it is about a third more data, and the whole file is in memory

## More Information

[OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html). The signatures are from the [MIME Sniffing Standard](https://mimesniff.spec.whatwg.org/).
