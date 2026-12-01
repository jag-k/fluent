---
"@jag-k/fluent-hono": patch
---

Take `@jag-k/fluent` as a peer dependency, so an app has one copy of the runtime.

- `@jag-k/fluent` is a peer dependency (`^`), no longer pinned to one version: updating the runtime doesn't need a new Hono binding.
- `createLocalized` accepts an `L10n` from another copy of `@jag-k/fluent` instead of failing on it.
