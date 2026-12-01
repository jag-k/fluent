import { afterAll, beforeAll, expect, test } from "vitest";
import { write } from "./write";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { code, defineConfig, types } from "@jag-k/fluent-kit";
import { Project } from "../src/project";

/**
 * An extracted catalogue whose path is a glob: the extractor writes `source`,
 * the source locale's other files are written by hand (texts named by data);
 * the `.d.ts` and the checks see them all, a translation is several files.
 */
let root = "";
let project: Project;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "l10n-source-"));
  await write(
    join(root, "src/page.ts"),
    `import { t } from "./l10n";
export const page = (kind: string) => [t({ id: "save", msg: "Save" }), t.byId(kind === "a" ? "outcome-a" : "outcome-b")];
`,
  );
  await write(join(root, "loc/en/ui/data.ftl"), "outcome-a = Done\noutcome-b = Failed\n");
  await write(join(root, "loc/ru/ui/code.ftl"), "save = Сохранить\n");
  await write(join(root, "loc/ru/ui/data.ftl"), "outcome-a = Готово\n");
  project = new Project(
    defineConfig({
      sourceLocale: "en",
      locales: ["en", "ru"],
      check: { missing: "warn" },
      catalogues: {
        ui: {
          files: (l) => `loc/${l}/ui/*.ftl`,
          generate: { "loc/en/ui/code.ftl": [code({ include: ["src"], modules: { "./l10n": { t: ["t"] } } })] },
          outputs: [types("loc/ui.d.ts")],
        },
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

test("extract writes the source file, refreshes translation context, and types every source file", async () => {
  const { changed, problems } = await project.extract();
  expect(problems).toEqual([]);
  expect(changed.toSorted()).toEqual(["loc/en/ui/code.ftl", "loc/ru/ui/code.ftl", "loc/ui.d.ts"]);
  expect(readFileSync(join(root, "loc/en/ui/code.ftl"), "utf8")).toContain("save = Save");
  expect(readFileSync(join(root, "loc/ru/ui/code.ftl"), "utf8")).toBe("# @used: src/page.ts:2\nsave = Сохранить\n");
  const dts = readFileSync(join(root, "loc/ui.d.ts"), "utf8");
  expect(dts).toContain('"save": Record<never, never>;');
  expect(dts).toContain('"outcome-a": Record<never, never>;');
});

test("check: the translation across its files; the hand-written source counts", async () => {
  const problems = (await project.check()).map((problem) => problem.message);
  expect(problems.some((message) => message.startsWith("outcome-b: missing"))).toBe(true);
  expect(problems.filter((message) => /^(save|outcome-a): missing/.test(message))).toEqual([]);
});
