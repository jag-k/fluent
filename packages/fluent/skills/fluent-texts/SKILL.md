---
name: fluent-texts
description: Write user-facing texts with @jag-k/fluent (t, msg, t.byId, Fluent FTL syntax, plurals, variables, Intl formatting). Use when adding or changing any text a user sees in a project that imports @jag-k/fluent, or when the l10n CLI reports a problem in a t()/msg() call.
license: MIT
---

# Texts with @jag-k/fluent

The source text lives in the code, written in the source language. Its id is
a hash of the text unless given; when a translation lacks it, the code's text
shows. Translations are FTL files that `l10n extract` (from `@jag-k/fluent-kit`)
fills from the code. Import `t` and `msg` from the project's own l10n module
(the one its `l10n.config` lists under `modules`), never build a translator
inline.

## The forms

```ts
t("Import from other apps");                         // id = hash of the text
t("Where the { $app } data is", { app });            // variables are FTL placeables, typed from the literal
t({ id: "import-title", msg: "Import" });            // an explicit id (stable across text edits)
t({ msg: "Open", context: "verb, a menu item" });    // context tells homonyms apart
t({ id: "x", msg: "…", comment: "Shown after a failed import." }); // a note for the translator

const labels = { follow: msg("Follow"), raid: msg("Raid from { $from }") } satisfies Record<Kind, Message>;
t(labels[kind], { from });                           // a text chosen by data: a map of msg() next to the code
t.byId("import-records", { count });                 // id only: the text lives in a catalogue (registries)
t.byId("import-folder.title");                       // .attr = a message attribute
if (t.has(id)) …                                     // a catalogue may lack an id named by data
```

## Rules the extractor and checks enforce

- **Literal texts only.** A template string or a variable as the text is an
  error: a text built at run time has no stable id. Put variables in the FTL
  (`{ $name }`) and pass them as args. For texts named by data, use a `msg()`
  map, or an explicit id: `t({ id, msg: data })`.
- **Call `t` during render**, directly by its name: not at module level (it
  won't follow a language switch; use `msg()` to define a text ahead), not
  through an alias or a variable holding `t`.
- **Every variable the text uses must be passed**, with a type that formats:
  a number, a `Date`, a string, or the `number(x, opts)` / `date(x, opts)` /
  `list(items)` wrappers from `@jag-k/fluent` for formatting options. Don't
  pre-format with `toLocaleString`/`Intl` at the call site: the locale is the
  translation's.
- **A word that changes with a number is a selector**, never a fixed form next
  to the number:

  ```ts
  t("{ $count ->\n  [one] { $count } file\n *[other] { $count } files\n}", { count });
  ```

  Use CLDR plural categories (`zero one two few many other`) and exact numbers
  (`[0]`); the default variant is marked `*`. A translation selects its own
  language's categories (Russian: `one few many other`).

- **Markup** inside a text uses named tags (`"Press <key>Esc</key>"`), rendered
  by a framework binding (`Localized` in `@jag-k/fluent-hono`). Don't split a
  sentence into several `t()` calls around an element.
- **Attributes** are one widget's other texts: `msg({ msg: "Check", attributes: { title: "Look for new data" } })`
  or `"Check\n.title = Look for new data"`; read with `t(message.title)` or
  `t.byId("id.title")`.
- Don't edit generated FTL files by hand (the config's `generate` targets):
  change the code and run `l10n extract`. Translations live in the other
  locales' files.

## After changing texts

Run the project's l10n scripts (usually `l10n extract`, then `l10n check`);
see the `fluent-cli` skill from `@jag-k/fluent-kit` for the workflow and how
to fix what `check` reports.
