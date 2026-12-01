import { describe, expect, test } from "vitest";
import { createTranslator, date, L10n, L10nState, messageId, msg, number, type Part } from "../src/index";
import { defineLayout, resourcesFor } from "../src/layout";

/** An `L10n` that records its errors instead of logging them. */
function make(options: Partial<ConstructorParameters<typeof L10n>[0]> = {}) {
  const errors: string[] = [];
  const l10n = new L10n({
    locale: "en",
    sourceLocale: "en",
    onError: (where, error) => errors.push(`${where}: ${error instanceof Error ? error.message : String(error)}`),
    ...options,
  });
  return { l10n, errors, t: createTranslator(l10n) };
}

describe("ids", () => {
  test("generated: stable, short, kebab-case", () => {
    const id = messageId("Import from other apps");
    expect(id).toMatch(/^m-[0-9a-z]{8}$/);
    expect(messageId("Import from other apps")).toBe(id);
    expect(messageId("Import from other apps!")).not.toBe(id);
  });

  test("re-indenting the code (a template literal, a JSX attribute) keeps the id", () => {
    expect(messageId("Check\n      .title = Find data")).toBe(messageId("Check\n.title = Find data"));
    expect(messageId("  Line one.\n        Line two.\n")).toBe(messageId("Line one.\nLine two."));
    expect(messageId("Line one.\n  Line two.")).not.toBe(messageId("Line one. Line two."));
  });

  test("context changes the generated id", () => {
    expect(messageId("Check", "a verb: scan the folder")).not.toBe(messageId("Check"));
    expect(messageId("Check", "a")).not.toBe(messageId("Check", "b"));
  });

  test("explicit id wins: the catalogue's message by that id", () => {
    const { t } = make({ locale: "ru", resources: ["import-title = Импорт из других программ"] });
    expect(t({ id: "import-title", msg: "Import from other apps" })).toBe("Импорт из других программ");
  });

  test("generated id: the catalogue's message by the hash", () => {
    const { t } = make({ locale: "ru", resources: [`${messageId("Import from other apps")} = Импорт`] });
    expect(t("Import from other apps")).toBe("Импорт");
  });

  test("one id, two texts: an error, the first text kept", () => {
    const { t, errors } = make();
    expect(t({ id: "same", msg: "One" })).toBe("One");
    expect(t({ id: "same", msg: "Two" })).toBe("One");
    expect(errors.join()).toContain("one id, two texts");
  });

  test("a dot is the message's attribute", () => {
    const { t } = make({ resources: ["import-folder-check = Check\n    .title = Find importable data"] });
    expect(t.byId("import-folder-check")).toBe("Check");
    expect(t.byId("import-folder-check.title")).toBe("Find importable data");
  });

  test("attributes written in the code's text", () => {
    const { l10n } = make();
    const formatted = l10n.format({ id: "check", msg: "Check\n.title = Find importable data" });
    expect(formatted).toEqual({ value: "Check", attributes: { title: "Find importable data" } });
  });

  test("attributes given apart (`attributes: { title }`): the same message as written in the text", () => {
    const { l10n, t } = make();
    const field = msg({ id: "font", msg: "Font", attributes: { hint: "Installed where { $app } runs", placeholder: "Font name" } });
    expect(field.msg).toBe("Font\n.hint = Installed where { $app } runs\n.placeholder = Font name");
    expect(t(field)).toBe("Font");
    expect(l10n.format(field, { app: "Inkwell" })).toEqual({ value: "Font", attributes: { hint: "Installed where Inkwell runs", placeholder: "Font name" } });
  });

  test("a message's attributes as its fields: t(font.hint), t(font[\"aria-label\"]); translated, else the code's text", () => {
    const font = msg({ id: "font", msg: "Font", attributes: { hint: "Installed where { $app } runs", "aria-label": "Font name" } });
    expect(font.hint.id).toBe("font.hint");
    const en = make();
    expect(en.t(font)).toBe("Font");
    expect(en.t(font.hint, { app: "Inkwell" })).toBe("Installed where Inkwell runs");
    expect(en.t(font["aria-label"])).toBe("Font name");
    const ru = make({ locale: "ru", resources: ["font = Шрифт\n    .hint = Установлен там, где { $app }"] });
    expect(ru.t(font.hint, { app: "Inkwell" })).toBe("Установлен там, где Inkwell");
    // Not translated: the code's English.
    expect(ru.t(font["aria-label"])).toBe("Font name");
    const generated = msg({ msg: "Size", attributes: { hint: "In pixels" } });
    expect(generated.hint.id).toBe(`${generated.id}.hint`);
    expect(() => msg({ id: "x", msg: "X", attributes: { id: "no" } as never })).toThrow('attribute "id"');
  });

  test("an attribute alone doesn't need the value's variables, and the translation stays in use", () => {
    const { t, errors } = make({ locale: "ru", resources: ["time = Время { $id }\n    .placeholder = 5м"] });
    const time = msg({ id: "time", msg: "Time of { $id }", attributes: { placeholder: "5m" } });
    expect(t(time.placeholder)).toBe("5м");
    expect(t(time, { id: "brb" })).toBe("Время brb");
    // The code's text compiled into the fallback for another message doesn't hide this one's translation.
    const other = msg({ id: "other", msg: "Other { $x }", attributes: { hint: "A hint" } });
    expect(t(other.hint)).toBe("A hint");
    expect(t(time, { id: "x" })).toBe("Время x");
    expect(errors).toEqual([]);
  });

  test("the value alone doesn't need its attributes' variables, and the translation stays in use", () => {
    const { t, errors } = make({ locale: "ru", resources: ["x = Версия\n    .copy = { $name } (копия)"] });
    const version = msg({ id: "x", msg: "Version", attributes: { copy: "{ $name } (copy)" } });
    expect(t(version)).toBe("Версия");
    expect(t(version.copy, { name: "Черновик" })).toBe("Черновик (копия)");
    expect(errors).toEqual([]);
  });

  test("one broken attribute falls back alone: the value and the other attributes stay translated", () => {
    const { l10n, errors } = make({ locale: "ru", resources: ["x = Версия { $n }\n    .copy = { $name } (копия)\n    .hint = Подсказка"] });
    const version = msg({ id: "x", msg: "Version { $n }", attributes: { copy: "Copy", hint: "A hint", extra: "Not translated" } });
    expect(l10n.format(version, { n: 2 })).toEqual({ value: "Версия 2", attributes: { copy: "Copy", hint: "Подсказка", extra: "Not translated" } });
    expect(errors).toEqual(["ru x.copy: Unknown variable: $name"]);
    // Neither formats: the translation, the variable's name in place.
    const both = make({ locale: "ru", resources: ["y = Игрек\n    .copy = { $name } (копия)"] });
    expect(both.l10n.format(msg({ id: "y", msg: "Y", attributes: { copy: "{ $name } (copy)" } })).attributes).toEqual({ copy: "{$name} (копия)" });
  });

  test("an attribute in neither language: its id shown, reported", () => {
    const { t, errors } = make({ locale: "ru", resources: ["x = Икс"] });
    expect(t.byId("x.nope")).toBe("x.nope");
    expect(errors).toEqual(['missing x.nope: no attribute "nope" of "x" in ru or en']);
  });

  test("msg: defined ahead, translated where shown", () => {
    const label = msg("Bot commands");
    const explicit = msg({ id: "import-part-counters", msg: "Counters" });
    expect(label.id).toBe(messageId("Bot commands"));
    expect(explicit.id).toBe("import-part-counters");
    const { t } = make({ locale: "ru", resources: ["import-part-counters = Счётчики"] });
    expect(t(label)).toBe("Bot commands");
    expect(t(explicit)).toBe("Счётчики");
  });

  test("byId: missing everywhere is reported and shows the id", () => {
    const { t, errors } = make();
    expect(t.byId("nope")).toBe("nope");
    expect(errors.join()).toContain("nope");
  });

  test("a non-literal text with an id: the catalogue first, the variable as the fallback", () => {
    const fromData: string = "Folder from settings";
    const { t } = make({ locale: "ru", resources: ["import-found-configured = Папка из настроек"] });
    expect(t({ id: "import-found-configured", msg: fromData })).toBe("Папка из настроек");
    expect(t({ id: "import-found-env", msg: fromData })).toBe("Folder from settings");
  });
});

describe("plurals by locale", () => {
  const ru = `files = { $count ->
    [one] { $count } файл
    [few] { $count } файла
    [many] { $count } файлов
   *[other] { $count } файла
}`;
  test.each([
    [0, "0 файлов"],
    [1, "1 файл"],
    [2, "2 файла"],
    [5, "5 файлов"],
    [11, "11 файлов"],
    [21, "21 файл"],
    [22, "22 файла"],
    [1.5, "1,5 файла"],
    [-1, "-1 файл"],
  ])("ru %p", (count, expected) => {
    const { t } = make({ locale: "ru", resources: [ru] });
    expect(t({ id: "files", msg: "{ $count } files" }, { count })).toBe(expected);
  });

  test("the translation chooses: the source has no selector", () => {
    const { t } = make({ locale: "ru", resources: [ru] });
    expect(t({ id: "files", msg: "Files: { $count }" }, { count: 3 })).toBe("3 файла");
  });

  test.each([
    [1, "one file"],
    [2, "2 files"],
    [21, "21 files"],
  ])("English fallback by en rules in a ru session: %p", (count, expected) => {
    const { t } = make({ locale: "ru" });
    expect(t("{ $count ->\n    [one] one file\n   *[other] { $count } files\n}", { count })).toBe(expected);
  });

  test("nested selectors", () => {
    const { t } = make({
      locale: "ru",
      resources: [
        `shared = { $gender ->
    [female] { $count ->
        [one] Она поделилась { $count } файлом
       *[other] Она поделилась { $count } файлами
    }
   *[other] { $count ->
        [one] Он поделился { $count } файлом
       *[other] Он поделился { $count } файлами
    }
}`,
      ],
    });
    const message = { id: "shared", msg: "Shared { $count } files" } as const;
    expect(t(message, { gender: "female", count: 1 } as never)).toBe("Она поделилась 1 файлом");
    expect(t(message, { gender: "male", count: 3 } as never)).toBe("Он поделился 3 файлами");
  });

  test("number(): Intl options from the code, NUMBER() in the translation overrides", () => {
    const { t } = make({ locale: "ru", resources: ["share = Доля { NUMBER($part, maximumFractionDigits: 0) }"] });
    expect(t("Share { $part }", { part: number(0.5, { style: "percent" }) })).toBe("Share 50%");
    expect(t({ id: "share", msg: "Share { $part }" }, { part: number(12.6) })).toBe("Доля 13");
  });

  test("date(): DATETIME with the code's options", () => {
    const { t } = make({ locale: "ru", resources: ["day = День: { $day }"] });
    const day = date(new Date(Date.UTC(2026, 10, 14, 12)), { timeZone: "UTC", day: "numeric", month: "long" });
    expect(t({ id: "day", msg: "Day: { $day }" }, { day })).toBe("День: 14 ноября");
  });
});

describe("FTL text in the code", () => {
  const { t, l10n } = make({
    resources: ["-brand = Acme", "other-msg = Other", "-section = { $case ->\n   *[nominative] Connections\n    [genitive] of Connections\n}"],
  });

  test("blanks at the edges are dropped", () => {
    expect(t("   hello  ")).toBe("hello");
    expect(t('{" "}hello{" "}')).toBe(" hello ");
  });

  test("braces as string literals", () => {
    expect(t('Use {"{"}name{"}"}')).toBe("Use {name}");
  });

  test("multi-line values keep their lines, the code's indentation dropped", () => {
    expect(
      t(`Steam: Library → Manage.
    Usual paths: C:\\Program Files (x86)\\Steam.
    # not a comment inside a value`),
    ).toBe("Steam: Library → Manage.\nUsual paths: C:\\Program Files (x86)\\Steam.\n# not a comment inside a value");
  });

  test("backslashes are text", () => {
    expect(t("D:\\SteamLibrary\\steamapps")).toBe("D:\\SteamLibrary\\steamapps");
  });

  test("terms, terms with parameters, message references", () => {
    expect(t("Made with { -brand }")).toBe("Made with Acme");
    expect(t('Open { -section(case: "genitive") }')).toBe("Open of Connections");
    expect(t("See { other-msg }")).toBe("See Other");
  });

  test("functions with options", () => {
    expect(t("{ NUMBER($n, minimumFractionDigits: 2) }", { n: 3 })).toBe("3.00");
  });

  test("invalid FTL in the code: reported, the id shown", () => {
    const errors: unknown[] = [];
    const broken = new L10n({ locale: "en", sourceLocale: "en", onError: (_where, error) => errors.push(error) });
    const t2 = createTranslator(broken);
    expect(t2("{ $unclosed", { unclosed: 1 })).toBe(messageId("{ $unclosed"));
    expect(errors.length).toBeGreaterThan(0);
    void l10n;
  });
});

describe("markup: format to parts", () => {
  const parts = (l10n: L10n, text: string, elements: string[], args?: Record<string, string | number>): Part[] =>
    l10n.formatToParts({ id: messageId(text), msg: text }, args, elements).value;

  test("named elements, nested", () => {
    const { l10n } = make();
    expect(parts(l10n, "Nothing found. <link>Open <b>the</b> connection</link>", ["link", "b"])).toEqual([
      "Nothing found. ",
      { element: "link", children: ["Open ", { element: "b", children: ["the"] }, " connection"] },
    ]);
  });

  test("self-closing element", () => {
    const { l10n } = make();
    expect(parts(l10n, "Press <key/> to go", ["key"])).toEqual(["Press ", { element: "key", children: [] }, " to go"]);
  });

  test("unknown tags stay text; a translation adding a tag the code doesn't give", () => {
    const { l10n } = make({ locale: "ru", resources: ["hint = <i>Ничего</i> не найдено. <link>Открыть</link>"] });
    expect(l10n.formatToParts({ id: "hint", msg: "Nothing found. <link>Open</link>" }, undefined, ["link"]).value).toEqual([
      "<i>Ничего</i> не найдено. ",
      { element: "link", children: ["Открыть"] },
    ]);
  });

  test("a translation missing a tag renders without the element", () => {
    const { l10n } = make({ locale: "ru", resources: ["hint = Ничего не найдено."] });
    expect(l10n.formatToParts({ id: "hint", msg: "Nothing found. <link>Open</link>" }, undefined, ["link"]).value).toEqual(["Ничего не найдено."]);
  });

  test("a variable's value can't open an element", () => {
    const { l10n } = make();
    expect(parts(l10n, "Where the { $app } data is, <link>open</link>", ["link"], { app: "<link>x</link>" })).toEqual([
      "Where the <link>x</link> data is, ",
      { element: "link", children: ["open"] },
    ]);
  });

  test("attributes come with the parts", () => {
    const { l10n } = make();
    expect(l10n.formatToParts({ id: "c", msg: "Check\n.title = Find data" }, undefined, []).attributes).toEqual({ title: "Find data" });
  });
});

describe("runtime", () => {
  test("missing catalogue: the code's text", () => {
    const { t } = make({ locale: "ru" });
    expect(t("Where the { $app } data is", { app: "Acme Notes" })).toBe("Where the Acme Notes data is");
  });

  test("broken translation: error logged, the code's text", () => {
    const { t, errors } = make({ locale: "ru", resources: ["import-title = { broken", "import-ok = Хорошо"] });
    expect(t({ id: "import-title", msg: "Import" })).toBe("Import");
    expect(t({ id: "import-ok", msg: "Fine" })).toBe("Хорошо");
    expect(errors.length).toBeGreaterThan(0);
  });

  test("a translation failing to format (unknown variable): error logged, the code's text", () => {
    const { t, errors } = make({ locale: "ru", resources: ["greet = Привет, { $nmae }"] });
    expect(t({ id: "greet", msg: "Hi, { $name }" }, { name: "Ann" })).toBe("Hi, Ann");
    expect(errors.join()).toContain("greet");
  });

  test("the source locale's catalogue holds refinements", () => {
    const { t } = make({ resources: ["records = { $count ->\n    [one] { $count } record\n   *[other] { $count } records\n}"] });
    expect(t({ id: "records", msg: "{ $count } records" }, { count: 1 })).toBe("1 record");
  });

  test("the fallback: the source's external and own files, except what only the code fills (the code carries that text)", () => {
    const config = defineLayout({
      sourceLocale: "en",
      locales: ["en", "ru"],
      catalogues: {
        ui: {
          files: (l) => [`src/locales/${l}/ui.ftl`, `src/locales/${l}/ids.ftl`],
          fromCode: ["src/locales/en/ui.ftl"],
          external: [(l) => `src/locales/${l}/terms.ftl`],
        },
      },
    });
    const files: Record<string, string> = {
      "src/locales/en/terms.ftl": "-connections-section = «Connections»",
      "src/locales/en/ui.ftl": "refined = Refined in the source",
      "src/locales/en/ids.ftl": "by-id = Named by data",
      "src/locales/ru/ui.ftl": "",
      "src/locales/ru/ids.ftl": "",
      "src/locales/ru/terms.ftl": "-connections-section = «Подключения»",
    };
    const refs = resourcesFor(config, "ui", "ru");
    expect(refs.skip).toEqual(["src/locales/en/ui.ftl"]);
    const fallback = refs.fallback.filter((path) => !refs.skip.includes(path));
    const { t } = make({ locale: "ru", resources: refs.resources.map((path) => files[path] ?? ""), fallback: fallback.map((path) => files[path] ?? "") });
    expect(t("Open { -connections-section }")).toBe("Open «Connections»");
    expect(t({ id: "refined", msg: "Code text" })).toBe("Code text");
    expect(t.byId("by-id")).toBe("Named by data");
  });

  test("switching the locale in place", () => {
    const state = new L10nState(new L10n({ locale: "en", sourceLocale: "en" }));
    const t = createTranslator(state);
    const seen: string[] = [];
    const stop = state.subscribe((l10n) => seen.push(l10n.locale));
    expect(t({ id: "title", msg: "Import" })).toBe("Import");
    state.set(new L10n({ locale: "ru", sourceLocale: "en", resources: ["title = Импорт"] }));
    expect(t({ id: "title", msg: "Import" })).toBe("Импорт");
    stop();
    state.set(new L10n({ locale: "en", sourceLocale: "en" }));
    expect(seen).toEqual(["ru"]);
  });

  test("several catalogues: code texts go to the first, byId to the first that has the id", () => {
    const errors: string[] = [];
    const onError = (where: string) => errors.push(where);
    const ui = new L10nState(new L10n({ locale: "ru", sourceLocale: "en", resources: ["import-title = Импорт"], onError }));
    const ids = new L10nState(new L10n({ locale: "ru", sourceLocale: "ru", resources: ["admin__save = Сохранить", "import-title = не отсюда"], onError }));
    const t = createTranslator([ui, ids]);
    expect(t.byId("import-title")).toBe("Импорт");
    expect(t.byId("admin__save")).toBe("Сохранить");
    expect(t("Close")).toBe("Close");
    expect(t.byId("nope")).toBe("nope");
    expect(errors).toEqual(["missing nope"]);
  });

  test("files per locale: a function or an explicit map (as a plugin's manifest has them); the source locale has no fallback", () => {
    const config = defineLayout({
      sourceLocale: "en",
      locales: ["en", "ru"],
      catalogues: {
        ui: { files: (l) => `src/locales/${l}/ui/*.ftl` },
        plugin: { files: { en: "locales/en.ftl", ru: ["locales/ru/*.ftl", "extra/ru.ftl"] } },
      },
    });
    expect(resourcesFor(config, "ui", "en")).toEqual({ resources: ["src/locales/en/ui/*.ftl"], fallback: [], skip: [] });
    expect(resourcesFor(config, "plugin", "ru")).toEqual({ resources: ["locales/ru/*.ftl", "extra/ru.ftl"], fallback: ["locales/en.ftl"], skip: [] });
  });

  test("custom functions from the config's runtime", () => {
    const { t } = make({ functions: { UPPER: ([value]) => String(value instanceof Object ? value.valueOf() : value).toUpperCase() } });
    expect(t("{ UPPER($name) }", { name: "ann" })).toBe("ANN");
  });
});
