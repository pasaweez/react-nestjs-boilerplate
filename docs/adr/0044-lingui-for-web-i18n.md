---
status: accepted
date: 2026-12-25
decision-makers: owner
---

# 0044. Lingui for the text of the web app

## Context and Problem Statement

The text of `apps/web` was written in the components, in English only. A project that needs a second language had to find and change every text first. How should the template keep its text?

## Decision Drivers

* The owner asked for i18n with Lingui, done the recommended way
* The English text stays the same, and the browser tests that read it keep passing
* A change of text without an updated catalog fails a check

## Considered Options

* No i18n library
* Lingui

Other libraries were not compared: the owner asked for Lingui.

## Decision Outcome

Chosen option: "Lingui". This decision adds English only. A second language is a later change.

* Lingui 6.13.0, exact versions, with [`@lingui/vite-plugin` and `macroTransform`](https://lingui.dev/ref/vite-plugin#native-macro-transform). No Babel plugin in our config.
* English is the source language, with [generated ids](https://lingui.dev/guides/explicit-vs-generated-ids).
* One catalog for each language, `apps/web/src/locales/{locale}.po`. Only the `.po` file is in git. Line numbers are off.
* `<Trans>` in JSX, `useLingui()` for strings in a component, `msg` for constants of a module ([lazy translation](https://lingui.dev/guides/lazy-translations)).
* A sentence with user, server or URL data uses `t`, not `<Trans>`. `<Trans>` reads markup in a value as its own tags, so `<b>x</b>` in a name would show as `x`.
* The catalog loads before the first render. If it fails, the page shows a plain English error.
* [`lingui check`](https://lingui.dev/ref/cli#check) runs `sync` and `missing`, in `pnpm check` and in CI. [`failOnMissing`](https://lingui.dev/ref/vite-plugin#failonmissing) is on for `vite build` only.
* Text from the API, from `packages/schemas` and from Better Auth is not translated.

### Consequences

* Good, because every text has one place to translate
* Bad, because a new or changed text needs `pnpm --filter @repo/web run i18n:extract`
* Bad, because all JavaScript files together grow from 597,470 to 613,547 bytes, and from 195,043 to 201,662 bytes with gzip (each file at level 9)
* Bad, because no check finds a text that nobody wrapped. A reviewer has to see it. [`no-unlocalized-strings`](https://github.com/lingui/eslint-plugin/blob/main/docs/rules/no-unlocalized-strings.md) is not in CI: it reports code values too, and [JS plugins of Oxlint](https://oxc.rs/docs/guide/usage/linter/js-plugins) are not stable

### Confirmation

`pnpm check` and the `static` CI job fail when a catalog is out of sync or has a missing translation. The browser tests read the English text.

## Pros and Cons of the Options

### No i18n library

* Good, because there are no more packages, no catalog and no extract step
* Bad, because a project with a second language has to find and change every text first

### Lingui

* Good, because one command lists the texts and a check finds a catalog that is out of date
* Bad, because of the costs under Consequences

## More Information

* i18n is common in templates, but not in all: 8 of 16 checked had it. That was 8 of 11 found by search and 0 of 5 picked by hand, so the share is not stable. None of the 8 used Lingui.
* Spike: https://github.com/pasaweez/lingui-vite-spike
