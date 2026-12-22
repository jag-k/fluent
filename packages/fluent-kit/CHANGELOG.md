# @jag-k/fluent-kit

## 0.3.1

### Patch Changes

- fe7f177: Write `/`-separated paths on Windows too: `@used` comments, problems and the order of extracted messages are the same on every system.

## 0.3.0

### Minor Changes

- a40e99a: Catalogues merge without conflicts on `@used` lines. `used: "file"` in the config lists each file once in `@used` instead of every `file:line`, so moving code changes no catalogue. `used: "none"` writes no `@used`. `l10n merge` is a Git merge driver for FTL files that resolves conflicts differing only in `@used` lines; `l10n setup-git` sets it up in the repository's config (run it in `prepare`, with `*.ftl merge=l10n` or similar in `.gitattributes`). The next `l10n extract` rewrites `@used` after a merge.

## 0.2.2

### Patch Changes

- d770d31: Keep watching after a failed extraction, and pick a catalogue for a regional locale.

  - `l10n extract --watch` and the bundler plugin in a dev server or watch mode report a failed run (a file that can't be read or written) and extract again on the next change, instead of stopping (the CLI exited on it).
  - `loadCatalogue` from `virtual:fluent/<catalogue>` takes any tag: `ru-RU` (or `ru_RU`) gets `ru`, an unknown locale the source locale's. The new `localeFor(locale)` export says which locale that is.
  - `@jag-k/fluent` is a dependency by range (`^`), not one pinned version.

- Updated dependencies [432b927]
- Updated dependencies [474504e]
  - @jag-k/fluent@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies:
  - @jag-k/fluent@0.2.1

## 0.2.0

### Minor Changes

- Add compact check output for Git hooks, selective translation stamping, and pruning for obsolete translations and unused source messages.
- Localize CLI help, status and diagnostics in English and Russian. Select the language like Git and load additional Fluent catalogues through `L10N_LOCALE_DIR`.
- Refresh source context in translation files during extraction and mark translations for review when their source text changes under the same id. Stamping reviewed translations clears the marker.

### Patch Changes

- Updated dependencies:
  - @jag-k/fluent@0.2.0

## 0.1.2

### Patch Changes

- Updated dependencies:
  - @jag-k/fluent@0.1.2

## 0.1.1

### Patch Changes

- just version bump for trusted publishing

- Updated dependencies:
  - @jag-k/fluent@0.1.1

## 0.1.0

### Minor Changes

- Initial version

### Patch Changes

- Updated dependencies:
  - @jag-k/fluent@0.1.0
