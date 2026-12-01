import { afterAll, beforeAll, expect, test } from "vitest";
import { write } from "./write";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { code, defineConfig, types } from "@jag-k/fluent-kit";
import { Project } from "../src/project";

/**
 * A catalogue written by hand (no `include`: texts named by id), several
 * files per locale: the CLI checks and stamps them file by file and types
 * them (`.d.ts` from every source file, concrete ids only); nothing is
 * extracted. No types here (`types: false`): a template id can't be
 * resolved, so it's reported as not literal.
 */
let root = "";
let project: Project;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "l10n-handwritten-"));
  await write(
    join(root, "loc/ru/ids/admin.ftl"),
    "admin__save = Сохранить\nadmin__records = { $count ->\n    [one] { $count } запись\n   *[many] { $count } записей\n}\nadmin__rules-outcomes-ok = Ок\nadmin__old = Старое\nadmin__shown = { admin__save }\nadmin__mapped = В карте\n",
  );
  await write(join(root, "loc/ru/ids/common.ftl"), "common__close = Закрыть\nadmin__save = Дубль\n");
  await write(join(root, "loc/en/ids/admin.ftl"), "admin__save = Save\n");
  await write(
    join(root, "src/page.ts"),
    `import { t } from "./l10n";
const MAP = { a: "admin__mapped" } as const;
export const page = (outcome: string) => [
  t.byId("admin__shown"),
  t.byId("common__close"),
  t.byId(MAP.a),
  t.byId(\`admin__rules-outcomes-\${outcome}\`),
  t.has("admin__nope"),
  t.byId(\`admin__gone-\${outcome}\`),
];
`,
  );
  project = new Project(
    defineConfig({
      sourceLocale: "en",
      locales: ["en", "ru"],
      check: { missing: "warn", stale: "error" },
      catalogues: {
        app: { files: (l) => `loc/${l}/app.ftl`, generate: { "loc/en/app.ftl": [code({ include: ["src"], modules: { "./l10n": { t: ["t"] } } })] } },
        "ui-ids": { sourceLocale: "ru", files: (l) => `loc/${l}/ids/*.ftl`, outputs: [types("loc/ui-ids.d.ts")] },
      },
    }),
    root,
    { types: false },
  );
});
afterAll(async () => {
  await project.close();
  rmSync(root, { recursive: true, force: true });
});

test("extract writes the .d.ts from every source file: concrete ids, no families", async () => {
  const { changed } = await project.extract();
  expect(changed).toContain("loc/ui-ids.d.ts");
  const dts = readFileSync(join(root, "loc/ui-ids.d.ts"), "utf8");
  expect(dts).toContain('"ui-ids": {');
  expect(dts).toContain('"admin__records": { "count": number | FluentNumber };');
  expect(dts).toContain('"common__close": Record<never, never>;');
  expect(dts).toContain('"admin__rules-outcomes-ok": Record<never, never>;');
  expect(dts).not.toContain("[id:");
});

test("the .d.ts is a build output: `types` writes it from the files on disk, a check writes it too and never fails on it", async () => {
  rmSync(join(root, "loc/ui-ids.d.ts"));
  expect(project.types()).toEqual(["loc/ui-ids.d.ts"]);
  expect(project.types()).toEqual([]);
  rmSync(join(root, "loc/ui-ids.d.ts"));
  const { problems } = await project.extract(true);
  expect(problems.filter((problem) => problem.where === "loc/ui-ids.d.ts")).toEqual([]);
  expect(readFileSync(join(root, "loc/ui-ids.d.ts"), "utf8")).toContain('"ui-ids": {');
});

test("check: a duplicate id across files, a translation's missing messages, unstamped ones", async () => {
  const problems = (await project.check()).map((problem) => `${problem.level} ${problem.where} ${problem.message}`);
  expect(problems).toContain("error loc/ru/ids/common.ftl:2 admin__save: also defined at loc/ru/ids/admin.ftl:1 (that one is used)");
  expect(problems).toContain("warn loc/en/ids/*.ftl common__close: missing");
  expect(problems.some((line) => line.includes("admin__save: not stamped (run `l10n stamp en admin__save`"))).toBe(true);
});

test("check: the source against the code: ids it lacks, ids not literal, messages nothing uses", async () => {
  const problems = (await project.check()).map((problem) => `${problem.level} ${problem.where} ${problem.message}`);
  expect(problems).toContain("error src/page.ts:8 admin__nope: the code asks for it, no source catalogue has it");
  expect(problems).toContain(
    "error src/page.ts:9 admin__gone-${string}: not a literal id: narrow the part to a union of literals, or pass the value to the message as a variable",
  );
  expect(problems).toContain("warn loc/ru/ids/admin.ftl:7 admin__old: unused (no code names it)");
  // Named by a call, a string in the code (a map), another message: used.
  for (const id of ["admin__shown", "admin__mapped", "admin__save", "common__close"])
    expect(problems.some((line) => line.includes(`${id}: unused`))).toBe(false);
});

test("stamp works file by file; a changed source makes it stale", async () => {
  expect(project.stamp("en")).toEqual(["loc/en/ids/admin.ftl"]);
  expect(readFileSync(join(root, "loc/en/ids/admin.ftl"), "utf8")).toContain("# ru: Сохранить\nadmin__save = Save");
  writeFileSync(join(root, "loc/ru/ids/admin.ftl"), readFileSync(join(root, "loc/ru/ids/admin.ftl"), "utf8").replace("Сохранить", "Сохранить всё"));
  const problems = await project.check();
  expect(problems.some((problem) => problem.level === "error" && problem.message.startsWith("admin__save: the source changed"))).toBe(true);
});

test("an attribute takes only its own variables", async () => {
  const { catalogueTypes } = await import("../src/generate");
  const dts = catalogueTypes("x", "field = { $name }\n    .hint = Up to { $max }\n    .placeholder = Type here\n", "x.ftl");
  expect(dts).toContain('"field": { "name": FluentVariable };');
  expect(dts).toContain('"field.hint": { "max": FluentVariable };');
  expect(dts).toContain('"field.placeholder": Record<never, never>;');
});
