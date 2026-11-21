---
name: fluent-hono
description: Localize hono/jsx UI with @jag-k/fluent-hono (Localized with elements inside a translated sentence, attributes onto an element, L10nProvider and useL10n for switching the language in place). Use when writing or changing hono/jsx components that show translated text with markup, links, keyboard keys or translated title/aria-label/placeholder attributes.
license: MIT
---

# hono/jsx with @jag-k/fluent-hono

Plain texts go through `t()` (see the `fluent-texts` skill from
`@jag-k/fluent`). `Localized` is for a sentence with elements inside, and for
an element whose attributes are translated. Import `Localized` from the
project's own l10n module (created with `createLocalized(state)`), the name its
`l10n.config` lists under `modules` so `l10n extract` finds the texts.

## Elements inside a sentence

```tsx
<Localized text="Nothing found. <link>Open the settings</link>" elems={{ link: <a href="/settings" /> }} />
<Localized text="Press <key>Esc</key> to close" elems={{ key: <kbd /> }} />
<Localized text="Hello, <b>{ $name }</b>" args={{ name }} elems={{ b: <strong /> }} />
```

- The text between the tags comes from the translation; the element (its
  type, `href`, classes) comes from `elems`. A translation may move the tags.
- Tags are names, not HTML: `<link>`, `<key>`. A tag the code doesn't give in
  `elems` is shown as text (and `l10n check` warns).
- Never split a sentence into several `t()` calls around an element.

## Attributes onto one child

```tsx
<Localized text={"Check\n.title = Look for new data"}>
  <button type="button" class="small" />
</Localized>
```

With exactly one child element, the message's attributes (`.title`,
`.aria-label`, `.placeholder`) go onto it and the value becomes its content.

## Props

`text` (a literal in the source language), `id` and `context` (as in `t`),
`comment` (for the translator), `elems`, `args`. `text`, `id`, `context` and
`comment` must be literals.

## Switching the language

```tsx
render(<L10nProvider state={state} render={() => <App />} />, root);
state.set(newL10n); // re-renders in place; t() and Localized read the new language
```

`useL10n()` inside the provider returns the current `L10n`. Create the
translator and `Localized` over the same `L10nState`.
