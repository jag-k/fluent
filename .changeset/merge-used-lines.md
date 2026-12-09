---
"@jag-k/fluent-kit": minor
---

Catalogues merge without conflicts on `@used` lines. `used: "file"` in the config lists each file once in `@used` instead of every `file:line`, so moving code changes no catalogue. `used: "none"` writes no `@used`. `l10n merge` is a Git merge driver for FTL files that resolves conflicts differing only in `@used` lines; `l10n setup-git` sets it up in the repository's config (run it in `prepare`, with `*.ftl merge=l10n` or similar in `.gitattributes`). The next `l10n extract` rewrites `@used` after a merge.
