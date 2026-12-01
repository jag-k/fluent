---
"@jag-k/fluent": patch
---

Report an attribute that neither the translation nor the source has.

- `t.byId("id.attr")` for such an attribute reports it through `onError` and shows the full `id.attr` instead of silently showing the message id.
- Errors about an attribute name it: `ru font.hint: …` instead of `ru font: …`.
