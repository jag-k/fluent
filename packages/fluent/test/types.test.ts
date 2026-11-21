import { expect, test } from "vitest";
import { createTranslator, L10n, msg, type VarsOf } from "../src/index";

/**
 * Type-level checks (`bun run typecheck` fails when an expectation breaks):
 * args typed from the FTL literal, no dynamic ids, `t.byId` typed by the
 * generated `.d.ts` (here a hand-written augmentation of a test catalogue).
 */
declare module "../src/index" {
  interface Catalogues {
    "types-test": { "import-records": { count: number }; "import-title": Record<never, never>; "import-folder-check.title": Record<never, never> };
    "types-test-ids": {
      admin__save: Record<never, never>;
      admin__records: { count: number };
      [id: `admin__rules-outcomes-${string}`]: Record<string, import("@fluent/bundle").FluentVariable>;
    };
  }
}

/** These tests are about types: the run-time misses ("no message …") are expected, kept off the output. */
const misses: string[] = [];
const quiet = () => new L10n({ locale: "en", sourceLocale: "en", onError: (where) => misses.push(where) });

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const assert = <T extends true>(): T => true as T;

test("variables from the literal", () => {
  assert<Equal<VarsOf<"Where the { $app } data is">, "app">>();
  assert<Equal<VarsOf<"{ $count ->\n  [one] { $count } file\n *[other] { $count } files\n}">, "count">>();
  assert<Equal<VarsOf<'{ NUMBER($part, style: "percent") } of { FN($a, $b) }'>, "part" | "a" | "b">>();
  assert<Equal<VarsOf<"Price: $5 and $name gave">, never>>();
  assert<Equal<VarsOf<"No variables">, never>>();
  assert<Equal<VarsOf<string>, string>>();
  expect(true).toBe(true);
});

test("id syntax: any case, ASCII only, a dot for an attribute; unions member by member", () => {
  // A catalogue not declared takes any id, so only the syntax is checked.
  const free = createTranslator(quiet());
  free.byId("title__byURL");
  free.byId("import-folder-check.title");
  free.byId("a1_b-c");
  // @ts-expect-error a space
  free.byId("bad id");
  // @ts-expect-error a digit first
  free.byId("1st");
  // @ts-expect-error Cyrillic isn't allowed in Fluent ids
  free.byId("заголовок");
  // @ts-expect-error a dot needs an attribute name after it
  free.byId("title.");
  // @ts-expect-error two dots
  free.byId("a.b.c");
  type Kind = "ok" | "bad kind";
  const kind = "ok" as Kind;
  // @ts-expect-error one member of the union isn't a valid id
  free.byId(`outcome-${kind}`);
  const known: "ok" | "error" = "ok";
  free.byId(`outcome-${known}`);
  // A part only known at run time passes the syntax check (`l10n check` and the run time see it).
  const fromData: string = "x";
  free.byId(`outcome-${fromData}`);
  // @ts-expect-error the static part is already wrong
  free.byId(`bad id-${fromData}`);
  expect(free.has("title__byURL")).toBe(false);
});

test("t: args checked, dynamic ids rejected", () => {
  const t = createTranslator<"types-test">(quiet());
  const app = "RutonyChat";
  expect(t("Where the { $app } data is", { app })).toBe("Where the RutonyChat data is");
  // @ts-expect-error a missing variable
  t("Where the { $app } data is");
  // @ts-expect-error an extra variable
  t("Where the { $app } data is", { app, extra: 1 });
  // @ts-expect-error args where the text has no variables
  t("Plain", { app });
  const built: string = `Hello ${app}`;
  // @ts-expect-error a text built at run time would be a dynamic id
  t(built);
  // @ts-expect-error a descriptor with a non-literal text needs an id
  t({ msg: built });
  expect(t({ id: "greeting", msg: built })).toBe("Hello RutonyChat");
  expect(t({ id: "where", msg: "Where the { $app } data is", context: "import dialog" }, { app })).toContain("RutonyChat");

  const font = msg({ id: "font", msg: "Font", attributes: { hint: "Installed where { $app } runs", placeholder: "Font name" } });
  t(font);
  t(font.hint, { app });
  t(font.placeholder);
  // @ts-expect-error an attribute's own variable missing
  t(font.hint);
  // @ts-expect-error the value has no variables, the attribute's aren't its
  t(font, { app });
  // @ts-expect-error no such attribute
  void (() => t(font.title));
  // Type-only (never run: the run time throws on a reserved name).
  const reserved = () =>
    // @ts-expect-error a reserved name: a field of the message
    msg({ id: "x", msg: "X", attributes: { context: "no" } });
  const builtAttribute = () =>
    // @ts-expect-error an attribute's text must be a literal
    msg({ id: "x", msg: "X", attributes: { hint: built } });
  void [reserved, builtAttribute];

  const label = msg("Bot { $kind }");
  expect(t(label, { kind: "commands" })).toBe("Bot commands");
  // @ts-expect-error a message defined ahead keeps its variables
  t(label);

  expect(t.byId("import-title")).toBe("import-title");
  t.byId("import-records", { count: 2 });
  t.byId("import-folder-check.title");
  // @ts-expect-error a variable of the wrong type
  t.byId("import-records", { count: "2" });
  // @ts-expect-error an unknown id
  t.byId("import-nope");

  const both = createTranslator<"types-test" | "types-test-ids">([quiet()]);
  both.byId("import-title");
  both.byId("admin__save");
  both.byId("admin__records", { count: 1 });
  // @ts-expect-error a variable missing, from the second catalogue
  both.byId("admin__records");
  // @ts-expect-error unknown in both
  both.byId("admin__nope");
  const outcome: string = "ok";
  both.byId(`admin__rules-outcomes-${outcome}`);
  expect(both.has(`admin__rules-outcomes-${outcome}`)).toBe(false);
  // @ts-expect-error a template id outside every declared family
  both.byId(`admin__other-${outcome}`);
  // A union of ids: each member wants its own variables, the call can't say which: any args.
  const which = "admin__save" as "admin__save" | "admin__records";
  both.byId(which, { count: 1 });
  both.byId(which);
});
