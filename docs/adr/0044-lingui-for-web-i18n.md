---
status: accepted
date: 2026-12-25
decision-makers: owner
---

# 0044. Lingui for the text of the web app

## Context and Problem Statement

The text of `apps/web` was written in the components, in English only. A project that needs a second language had to find and change every text first. How should the template keep its text, and how does a user get it in another language?

## Decision Drivers

* The owner asked for i18n with Lingui, done the recommended way
* The English text stays the same, and the browser tests that read it keep passing
* A change of text without an updated catalog fails a check

## Considered Options

* No i18n library
* Lingui

Other libraries were not compared: the owner asked for Lingui.

## Decision Outcome

Chosen option: "Lingui", with English and Thai.

* Lingui 6.13.0, exact versions, with [`@lingui/vite-plugin` and `macroTransform`](https://lingui.dev/ref/vite-plugin#native-macro-transform). No Babel plugin in our config.
* English is the source language, with [generated ids](https://lingui.dev/guides/explicit-vs-generated-ids).
* One catalog for each language, `apps/web/src/locales/{locale}.po`. Only the `.po` file is in git. Line numbers are off.
* `<Trans>` in JSX, `useLingui()` for strings in a component, `msg` for constants of a module ([lazy translation](https://lingui.dev/guides/lazy-translations)).
* A sentence with user, server or URL data uses `t`, not `<Trans>`. `<Trans>` reads markup in a value as its own tags, so `<b>x</b>` in a name would show as `x`.
* The catalog loads before the first render. If it fails, `en` loads. If that fails too, the page shows a plain English error.
* [`lingui check`](https://lingui.dev/ref/cli#check) runs `sync` and `missing`, in `pnpm check` and in CI. [`failOnMissing`](https://lingui.dev/ref/vite-plugin#failonmissing) is on for `vite build` only.
* The language is the saved choice, else the first entry of [`navigator.languages`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/languages) whose language we have, else `en`. W3C says to let the user [override a detected language](https://www.w3.org/International/questions/qa-when-lang-neg). The language is not in the URL.
* Only a choice of the user is saved: the language code, in `localStorage`. A detected language is not saved.
* The switcher is one button for each language, with its name in that language, `lang` and no flag ([USWDS](https://designsystem.digital.gov/patterns/select-a-language/two-languages/), [GOV.UK](https://design-system.service.gov.uk/components/language-navigation/)). W3C advises against [a pull-down for few languages](https://www.w3.org/International/questions/qa-navigation-select).
* A switch happens in place, with no reload, so typed text stays. `<html lang>` follows the language ([WCAG 2.2, 3.1.1](https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html)).
* Dates use `Intl` with the language of the app and the default calendar of that language, so Thai shows [Buddhist years](https://unicode.org/reports/tr35/tr35-dates.html). The due date of the tasks example stays Gregorian, to match the date input.
* The web app has its own text for the Better Auth error codes that a user can cause (`features/auth/result.ts`). An unknown code shows the text of the server.
* Text from the API, from `packages/schemas` and other text from Better Auth is not translated.

### Consequences

* Good, because every text has one place to translate
* Bad, because every new text also needs a Thai translation, or `pnpm check` and the build fail. The Thai text has not been reviewed by a person
* Bad, because a switch that cannot load its catalog changes nothing and shows no message
* Bad, because a text already held in the page (a form error, "Copied.") keeps the old language until the next action
* Bad, because `/v1` errors, event summaries and holiday names stay English. So do Better Auth errors with no code (too many requests) or with a general code (an email that the server refuses at sign-up)
* Bad, because a new or changed text needs `pnpm --filter @repo/web run i18n:extract`
* Bad, because all JavaScript files together grow from 597,470 to 630,231 bytes, and from 195,043 to 207,140 bytes with gzip (each file at level 9). A user loads one catalog: `en` is 7,081 bytes (3,307 with gzip), `th` 13,772 (3,917)
* Bad, because no check finds a text that nobody wrapped. A reviewer has to see it. [`no-unlocalized-strings`](https://github.com/lingui/eslint-plugin/blob/main/docs/rules/no-unlocalized-strings.md) is not in CI: it reports code values too, and [JS plugins of Oxlint](https://oxc.rs/docs/guide/usage/linter/js-plugins) are not stable

### Confirmation

`pnpm check` and the `static` CI job fail when a catalog is out of sync or has a missing translation. `apps/web/e2e/` reads the English text; `language.spec.ts` runs a Thai browser. `src/i18n.test.ts` covers the order of detection.

## Pros and Cons of the Options

### No i18n library

* Good, because there are no more packages, no catalog and no extract step
* Bad, because a project with a second language has to find and change every text first

### Lingui

* Good, because one command lists the texts and a check finds a catalog that is out of date
* Bad, because of the costs under Consequences

## More Information

Against this decision:

* [TanStack Router](https://tanstack.com/router/latest/docs/guide/internationalization-i18n) leads with the language in the URL, and [Google](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites) asks for one URL per language on public pages. This app has no public pages.
* [USWDS](https://designsystem.digital.gov/patterns/select-a-language/two-languages/) warns against redirects by the browser language. We do not redirect.
* A pull-down grows better if a project adds many languages.
* The saved choice and consent: [WP29 Opinion 04/2012](https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2012/wp194_en.pdf), section 3.6, exempts only session or short-term storage of a language choice. For longer storage it accepts a clear notice beside the control as consent. The template has no such notice. Thailand's [DGA standard 3.0](https://standard.dga.or.th/wp-content/uploads/2023/09/%E0%B8%A1%E0%B8%AA%E0%B8%9E%E0%B8%A3.-11-2566-%E0%B8%A7%E0%B9%88%E0%B8%B2%E0%B8%94%E0%B9%89%E0%B8%A7%E0%B8%A2%E0%B8%A1%E0%B8%B2%E0%B8%95%E0%B8%A3%E0%B8%90%E0%B8%B2%E0%B8%99%E0%B9%80%E0%B8%A7%E0%B9%87%E0%B8%9A%E0%B9%84%E0%B8%8B%E0%B8%95%E0%B9%8C%E0%B8%A0%E0%B8%B2%E0%B8%84%E0%B8%A3%E0%B8%B1%E0%B8%90-%E0%B9%80%E0%B8%A7%E0%B8%AD%E0%B8%A3%E0%B9%8C%E0%B8%8A%E0%B8%B1%E0%B8%99-3.0.pdf) asks government sites for consent first. A project with such users must check. This is not legal advice.

Other facts:

* i18n is common in templates, but not in all: 8 of 16 checked had it. That was 8 of 11 found by search and 0 of 5 picked by hand, so the share is not stable. None of the 8 used Lingui.
* Spike: https://github.com/pasaweez/lingui-vite-spike
