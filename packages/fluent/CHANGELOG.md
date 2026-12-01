# @jag-k/fluent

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
