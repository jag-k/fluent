---
"@jag-k/fluent-kit": patch
---

Keep watching after a failed extraction, and pick a catalogue for a regional locale.

- `l10n extract --watch` and the bundler plugin in a dev server or watch mode report a failed run (a file that can't be read or written) and extract again on the next change, instead of stopping (the CLI exited on it).
- `loadCatalogue` from `virtual:fluent/<catalogue>` takes any tag: `ru-RU` (or `ru_RU`) gets `ru`, an unknown locale the source locale's. The new `localeFor(locale)` export says which locale that is.
- `@jag-k/fluent` is a dependency by range (`^`), not one pinned version.
