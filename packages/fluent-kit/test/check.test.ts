import { expect, test } from "vitest";
import { checkCatalogue } from "../src/check";

const levels = { missing: "error", fallback: "error", todo: "warn", stale: "off", source: "error", unused: "warn", hardcoded: "warn" } as const;

const check = (source: string, translation: string, locale = "ru") =>
  checkCatalogue(
    {
      source: [{ path: "en.ftl", text: source }],
      sourceLocale: "en",
      translations: [{ locale, where: `${locale}.ftl`, files: [{ path: `${locale}.ftl`, text: translation }] }],
      extracted: new Map(),
      byHand: true,
      functions: [],
    },
    levels,
  )
    .map((problem) => `${problem.level} ${problem.message}`)
    .filter((line) => !line.includes("not stamped"));

test("a translation's shape against the source's: a value on one side only, an attribute missing or extra", () => {
  const source = "field = Name\n    .hint = Your name\nonly = \n    .title = Title\n";
  expect(check(source, "field = Имя\n    .hint = Ваше имя\nonly =\n    .title = Заголовок\n")).toEqual([]);
  expect(check(source, "field =\n    .hint = Ваше имя\n    .label = Метка\nonly = Значение\n    .title = Заголовок\n")).toEqual([
    "error field: the value is missing (the source has one)",
    "warn field.label: not in the source (it never shows)",
    "warn only: has a value, the source has only attributes (it never shows)",
  ]);
  expect(check(source, "field = Имя\nonly =\n    .title = Заголовок\n")).toEqual(["error field.hint: missing"]);
});

test("plural variants the locale never selects; exact numbers and string selectors are fine", () => {
  const source = "items = { $count ->\n    [one] { $count } item\n   *[other] { $count } items\n}\nkind = { $kind ->\n    [one] One\n   *[other] Other\n}\n";
  const translation =
    "items = { $count ->\n    [zero] нет\n    [0] ничего\n    [one] { $count } штука\n    [few] { $count } штуки\n   *[many] { $count } штук\n}\n" +
    "kind = { $kind ->\n    [one] Один\n   *[other] Другой\n}\n";
  expect(check(source, translation).filter((line) => line.includes("never selected"))).toEqual([
    "warn items: the translation's variant [zero] on $count is never selected in ru (it has one, few, many, other; an exact number is [0])",
  ]);
});
