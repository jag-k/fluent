---
name: fluent-cli
description: Run and configure the l10n CLI of @jag-k/fluent-kit (extract, check, types, stamp, prune, watch; l10n.config.ts) and fix the problems it reports (missing or stale translations, l10n-todo, unknown variables, plural variants, hardcoded text, out-of-date catalogues). Use after changing texts in a project that uses @jag-k/fluent, when adding a locale or a translation, or when `l10n check` fails.
license: MIT
---

# The l10n CLI

Runs on Node ≥ 22.18 or Bun (`bun --bun l10n` when the config imports paths
without extensions or relies on tsconfig `paths`). Prefer the project's own
package scripts if it has them (`pnpm l10n`, `bun run l10n`): they may chain
more steps.

| Command                     | Use                                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| `l10n extract`              | After changing texts: rewrites the generated source catalogues and the `.d.ts` typing `t.byId`.          |
| `l10n extract --check`      | In CI: writes nothing, exit 1 when something is out of date.                                             |
| `l10n extract -w`           | While developing without a bundler plugin.                                                               |
| `l10n check`                | Extraction up to date, then every catalogue and translation. Exit 1 on errors; warnings don't fail.      |
| `l10n types`                | Only the `.d.ts`, from the catalogues on disk (fresh checkout, before a typecheck).                      |
| `l10n stamp <locale> <id…>` | Records the current source for the translations you reviewed.                                            |
| `l10n prune --dry-run`      | Previews removal of obsolete translations and unused hand-written source messages with `unused` enabled. |

Exit codes are 0 for success, 1 for problems and 2 for usage, config or Git errors. `l10n --help` lists
everything.

For hooks, use `l10n check --summary` for warning counts by kind and file, or
`l10n check --changed` to detail warnings for staged entries relative to
`HEAD`. `--changed=<ref>` compares the working tree to a Git commit.
Use `--verbose` to show every warning even when `check.output` is `"summary"`.
Every mode prints errors in full.

The CLI follows the terminal's language. Set `LC_ALL=C` when you need
English diagnostics in a script. The terminal language is independent of
the project's translation locales.

A project may use the bundler plugin (`@jag-k/fluent-kit/vite`, `/rollup`,
`/rolldown`, `/webpack`, `/rspack`, `/esbuild`, `/bun` in its bundler config).
By default it only checks: a call's error stops the module at its line, and a
one-shot build fails when `l10n check` has errors (out-of-date catalogues
included); nothing is written. With `write: true` (usually only for the dev
server) it extracts like `l10n extract -w`. So a failing production build
with "out of date" means: run `l10n extract` (or the dev server with
`write`) and commit the catalogues. `virtual:fluent/<catalogue>` exports
`loadCatalogue(locale)` (types: `@jag-k/fluent-kit/client`).

## Workflow

1. Change texts in the code (see the `fluent-texts` skill).
2. `l10n extract`. Never edit a generated file (a `generate` target in the
   config) by hand: a message written there is dropped with an error.
   Extraction refreshes source context on existing translations and marks
   translations of changed source text with `# l10n-todo`.
3. Translate in the other locales' files (`files` in the config), same ids.
   Keep the FTL syntax: variables `{ $x }`, terms `{ -term }`, selectors.
4. `l10n stamp <locale> <id…>` for the reviewed translations, then
   `l10n check`. Stamping clears the review marker for those translations.
   Use `--all` when the whole locale has been reviewed.

## Fixing `l10n check`

- **`<id>: missing` / `the value is missing`**: add the message to that locale.
- **`not stamped`** (warn): review the translation, then `l10n stamp <locale> <id>`.
- **`the source changed since it was translated (was: …)`**: update the
  translation to the new source text, then stamp again. Don't stamp without
  updating it.
- **`l10n-todo left`**: a generated message whose plural or gender forms need
  a human. Fix the forms in the source text in the code (selectors), then
  remove the `# l10n-todo` line.
- **`uses $x, the code doesn't pass it`** / **`the text uses $x, the call
  doesn't pass it`**: pass the variable, or remove it from the text.
- **`variant [zero] … is never selected in ru (it has one, few, many, other…)`**:
  use the locale's categories or an exact number (`[0]`).
- **`selects plural forms on $x, a string`**: plural variants need a number;
  pass a number or use string variants.
- **`hardcoded text “…”`**: show it through `t()`; a brand or service name may
  go into `code({ allow: [...] })` instead.
- **`obsolete (not in the source catalogue)`** / **`unused (no code names it)`**:
  preview removals with `l10n prune --dry-run`, then run `l10n prune`.
- **`the text must be a literal`**, **`t() at module level`**, **`not called
  directly`**: rewrite the call (`fluent-texts` skill).
- **`out of date: run l10n extract`**: run it and commit the result.

## Merge conflicts in catalogues

Conflicts on `# @used:` lines alone come from code moving on both branches.
With `merge=l10n` in `.gitattributes` and `l10n setup-git` run (usually in
`prepare`), Git resolves them; `used: "file"` in the config avoids most of
them. Otherwise resolve them by hand however you like (keep either side's
`@used`), then run `l10n extract`: it rewrites `@used` from the merged code.
Conflicts in message values or other comments are real: resolve them as
text.

## Config

`l10n.config.ts` (or `.mts`, `.js`, `.mjs`; the first wins, `--config <path>`
picks one) next to `package.json`:

```ts
import { code, defineConfig, types } from "@jag-k/fluent-kit";

export default defineConfig({
  sourceLocale: "en",
  locales: ["en", "ru"],
  catalogues: {
    app: {
      files: (locale) => `locales/${locale}/*.ftl`,
      generate: { "locales/en/app.ftl": [code({ include: ["src"], modules: { "./l10n": { t: ["t"], msg: ["msg"] } } })] },
      outputs: [types("types/l10n.d.ts")],
    },
  },
});
```

`modules` keys are import specifiers as the code writes them (anything
resolving to the same file matches too). `check` sets levels (`off`/`warn`/
`error`) for `missing`, `fallback`, `todo`, `stale`, `source`, `unused`,
`hardcoded`. The `.d.ts` output is a build output: gitignore it and run
`l10n types` before a typecheck.
