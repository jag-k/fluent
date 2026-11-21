# @jag-k/fluent-hono

[`hono/jsx`](https://hono.dev/docs/guides/jsx) binding for `@jag-k/fluent`, as `@fluent/react` is for React: elements inside a translated sentence, attributes onto an element, and switching the language in place.

Under development and not yet published: APIs may change.

```sh
npm install @jag-k/fluent @jag-k/fluent-hono hono
```

## Usage

```tsx
import { createTranslator, L10n, L10nState } from "@jag-k/fluent";
import { createLocalized, L10nProvider } from "@jag-k/fluent-hono";
import { render } from "hono/jsx/dom";

export const state = new L10nState(new L10n({ locale: "en", sourceLocale: "en" }));
export const t = createTranslator(state);
export const Localized = createLocalized(state);

function Empty() {
  return (
    <p>
      {/* the link's text comes from the translation */}
      <Localized text="Nothing found. <link>Open the settings</link>" elems={{ link: <a href="/settings" /> }} />
      {/* one child: the message's attributes go onto it, the value becomes its content */}
      <Localized text={"Check\n.title = Look for new data"}>
        <button type="button" />
      </Localized>
    </p>
  );
}

render(<L10nProvider state={state} render={() => <Empty />} />, document.body);
// later: state.set(new L10n({ locale: "ru", ... })) re-renders in Russian
```

- `createLocalized(source)`: a `Localized` component bound to an `L10n`, an `L10nState` or a getter. Props: `text` (FTL with named tags), `id`, `context`, `comment`, `elems` (an element per tag) and `args`. A tag the code doesn't give stays text.
- `L10nProvider({ state, render })`: re-renders its tree when the state switches the language. `useL10n()` inside it returns the current `L10n`.
- `renderParts(parts, elems)`: formatted parts as `hono/jsx` children, for your own components.

To have `l10n extract` find `Localized` texts, export it from your module under a name the config lists: `modules: { "./l10n": { t: ["t"], Localized: ["Localized"] } }`.

## License

MIT
