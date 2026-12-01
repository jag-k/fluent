# @jag-k/fluent

[Fluent](https://projectfluent.org) localization with the source text in the code. You write `t("Hello, { $name }!")` in your source language. The id comes from the text, and the code's text is the fallback when a translation is missing. Translations are ordinary FTL files. Works in browsers, Node and Bun, with no framework.

Under development and not yet published: APIs may change.

```sh
npm install @jag-k/fluent
```

## Quickstart

```ts
// l10n.ts: the app's `t`
import { createTranslator, L10n } from "@jag-k/fluent";
export { msg } from "@jag-k/fluent";

const ru = `greeting = Привет, { $name }!`; // usually read from locales/ru/*.ftl
export const t = createTranslator(new L10n({ locale: "ru", sourceLocale: "en", resources: [ru] }));
```

```ts
import { msg, t } from "./l10n";

t({ id: "greeting", msg: "Hello, { $name }!" }, { name: "Ada" }); // "Привет, Ada!"
t("Not translated yet"); // "Not translated yet": the code's text
t("{ $count ->\n  [one] One file\n *[other] { $count } files\n}", { count: 3 });

const labels = { follow: msg("Follow"), raid: msg("Raid from { $from }") }; // texts named by data
t(labels.raid, { from: "Ada" });
```

In TypeScript, a literal's variables are typed: `t("Hello, { $name }!")` without `{ name }` is a type error.

## The forms of `t`

- `t("Text")`: the id is a hash of the text (`messageId`).
- `t({ id, msg, context, comment }, args)`: an explicit id, a `context` to tell apart homonyms, and a note for the translator.
- `t(message, args)`: a message defined ahead with `msg(...)`. A map of them (`labels[kind]`) is how you show a text chosen by data.
- `t.byId("id", args)`: the id only, with the text living in a catalogue. `id.attr` names an attribute. Ids and variables are typed by the `.d.ts` that `l10n extract` writes (see `@jag-k/fluent-kit`).
- `t.has("id")`: whether any catalogue has the id.

Call `t` during render, not at module level and not through an alias. That is how the extractor finds the texts, and how a language switch shows up.

## When a translation falls short

The page always shows something: a problem goes to `onError` (by default `console.warn`), never a throw.

- The fallback is per part. A message's value and each of its attributes are formatted on their own, so an attribute that is missing from the translation, or fails (a variable the call doesn't pass), comes from the code's text while the rest stays translated.
- `t(message)` formats the value only, and `t(message.attr)` that attribute only: one part's variables are never needed for another.
- A part that neither language has shows its id (`zzz`, `font.nope`).

## Runtime API

- `new L10n({ locale, sourceLocale, resources, fallback, functions, onError })`: one language. The locale's FTL comes first; then a source-language bundle holds the code's texts and any `fallback` FTL, so English plurals follow English rules.
- `createTranslator<"catalogue">(source | sources[])`: `t` over an `L10n`, an `L10nState` or a getter. With several catalogues, texts from the code go to the first, and `t.byId` takes the first catalogue that has the id.
- `L10nState`: the current `L10n`, switchable in place (`set`, `subscribe`). Framework bindings re-render on a switch.
- `number`, `date`, `list` and `intlFunctions`: `Intl` values and functions for translations.
- Loading in a browser: `inlineScript` (the server inlines catalogues into the page), `inlined`, `l10nFrom`, `fetchCatalogue` (switching language without a reload). `fetchCatalogue` rejects when the response isn't a catalogue; `l10nFrom` given something that isn't one reports it and shows the code's texts.
- `@jag-k/fluent/layout`: where the catalogues are (`defineLayout`: locales, each catalogue's `files` per locale, `external` FTL, `fromCode`), and what a server builds a page's catalogues with: `resourcesFor`, `negotiate`, `localesOf`, `runtimeOf`. The tooling's config (`@jag-k/fluent-kit`) extends a layout.

## Related packages

- `@jag-k/fluent-kit`: the `l10n` CLI. It extracts the code's texts into FTL, types `t.byId`, and checks translations.
- `@jag-k/fluent-hono`: `Localized` and language switching for `hono/jsx`.

## License

MIT
