---
status: accepted
date: 2026-12-26
decision-makers: owner
---

# 0050. Docusaurus shows the docs folder

## Context and Problem Statement

A project made from this template gets a `docs/` folder, but no site to read it on and no rule for where a new document goes. Which tool shows the documents, and how are they arranged?

## Decision Drivers

* Each document exists once
* Our files need few changes
* A link to a missing page fails the build
* Search finds a Thai word in the middle of a sentence, with no outside service
* A project can remove the site

## Considered Options

* Docusaurus
* Starlight
* VitePress
* No app, Markdown on GitHub

## Decision Outcome

Chosen option: "Docusaurus". Docusaurus 3 lives in `apps/docs` and reads `docs/` in place.

* Structure: the files keep their paths, `docs/README.md` is the index, and there is no empty section.
* Format: plain `.md`. Decision records use MADR 4. No owner or review date fields.
* Search: Pagefind runs on the build output, forced to Thai.
* The site runs on a local machine and builds in CI. It has no image and no hosting.

### Consequences

* Good, because GitHub, editors, agents and the site read the same files
* Good, because `pnpm build` and `pnpm test` do not run it
* Bad, because it adds about 990 packages to the lockfile and about 240 MB to `node_modules`
* Bad, because `pnpm audit` lists 24 more advisories, 3 of them critical (2026-12-26). They are in the tools that build and preview the site, not in the images of `api`, `events` or `mcp`
* Bad, because about 100 packages stay in the lockfile after the site is removed
* Bad, because English words are not stemmed: the search index is Thai
* Bad, because `pnpm docs:dev` has no search
* Bad, because Pagefind is not part of Docusaurus
* Bad, because `apps/docs/package.json` must not have `"type": "module"`, and must keep `browserslist`

### Confirmation

`pnpm docs:build` runs in CI. Search and diagrams were tested by hand in a browser, not in CI.

## Pros and Cons of the Options

Measured with the `docs/` folder of one commit and each default theme.

| | Docusaurus 3.10.2 | Starlight 0.43.4 | VitePress 1.6.4 |
|---|---|---|---|
| `node_modules` | 291 MB | 203 MB | 110 MB |
| Build without cache | 19.4 s | 5.1 s | 5.8 s |
| Link to a missing page | build fails | build passes | build fails |

### Docusaurus

* Good, because it needed the fewest changes to our files
* Good, because it is React, like `web`
* Bad, because it is the largest install

### Starlight

* Good, because Thai search is built in and it builds faster
* Bad, because each file needs a `title`, and a plugin must check links

### VitePress

* Good, because it is the smallest install
* Bad, because it needed config for links and two Vue aliases

### No app

* Good, because it costs nothing
* Bad, because there is no site to search or to share

## More Information

[Issue 46](https://github.com/pasaweez/react-nestjs-boilerplate/issues/46) has the research.
