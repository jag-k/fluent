---
"@jag-k/fluent": patch
---

Fix attribute translations being ignored for messages with variables.

- Format only the requested attribute in `formatValue`, so the value's variables cannot fail it.
- Use a translation for an attribute only when it defines that attribute, otherwise fall back to the source.
- Exclude code-compiled texts in `has` only for the source fallback bundle, so other locales' translations count.
- Add a test for attribute-only messages and for translations that override code texts.
