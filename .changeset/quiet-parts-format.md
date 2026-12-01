---
"@jag-k/fluent": patch
---

Fix translated values falling back to the source text when an attribute has a variable.

- `t(message)` formats only the value, so an attribute's variables that the call doesn't pass no longer send the translated value back to the source language.
- `format` (and `Localized`) falls back per part: an attribute that fails or is missing in the translation comes from the source, while the value and the other attributes stay translated.
