# @jag-k/fluent

## 0.2.1

### Patch Changes

- Fix translated values falling back to the source text when an attribute has a variable.

  - `t(message)` formats only the value, so an attribute's variables that the call doesn't pass no longer send the translated value back to the source language.
  - `format` (and `Localized`) falls back per part: an attribute that fails or is missing in the translation comes from the source, while the value and the other attributes stay translated.

## 0.2.0

- Release the runtime at the same version as the updated Fluent CLI and Hono binding.

## 0.1.2

### Patch Changes

- Fix attribute translations being ignored for messages with variables.

  - Format only the requested attribute in `formatValue`, so the value's variables cannot fail it.
  - Use a translation for an attribute only when it defines that attribute, otherwise fall back to the source.
  - Exclude code-compiled texts in `has` only for the source fallback bundle, so other locales' translations count.
  - Add a test for attribute-only messages and for translations that override code texts.

## 0.1.1

### Patch Changes

- just version bump for trusted publishing

## 0.1.0

### Minor Changes

- Initial version
