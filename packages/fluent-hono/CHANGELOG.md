# @jag-k/fluent-hono

## 0.2.2

### Patch Changes

- 349cdbe: Take `@jag-k/fluent` as a peer dependency, so an app has one copy of the runtime.

  - `@jag-k/fluent` is a peer dependency (`^`), no longer pinned to one version: updating the runtime doesn't need a new Hono binding.
  - `createLocalized` accepts an `L10n` from another copy of `@jag-k/fluent` instead of failing on it.

## 0.2.1

### Patch Changes

- Updated dependencies:
  - @jag-k/fluent@0.2.1

## 0.2.0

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
