import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { code, defineConfig } from "../src/config";
import { Project } from "../src/project";
import { write } from "./write";

/** Without TypeScript (`types: false`, as in a JavaScript project): the expressions' shapes type the variables. */
let root = "";
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "fluent-syntactic-"));
  await write(join(root, "src/l10n.js"), "export const t = (message) => String(message);\n");
  await write(
    join(root, "src/app.js"),
    `import { t } from "./l10n.js";
export const a = (items, name) => [
  t({ id: "files", msg: "{ $count } files, { $size } on disk" }, { count: items.length, size: (items.length * 2).toFixed(1) }),
  t({ id: "greeting", msg: "{ $name ->\\n  [one] Hi\\n *[other] Hello\\n}" }, { name: name.trim() }),
];
`,
  );
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

test("the shapes give @vars and the checks that need a type", async () => {
  const config = defineConfig({
    sourceLocale: "en",
    locales: ["en"],
    catalogues: {
      app: { files: (l) => `locales/${l}/*.ftl`, generate: { "locales/en/app.ftl": [code({ include: ["src"], modules: { "./l10n.js": { t: ["t"] } } })] } },
    },
  });
  const project = new Project(config, root, { types: false });
  try {
    expect((await project.extract()).problems).toEqual([]);
    const text = readFileSync(join(root, "locales/en/app.ftl"), "utf8");
    expect(text).toContain("# @vars: $count (number), $size (string)");
    const problems = await project.check();
    expect(problems.filter((problem) => problem.level === "error").map((problem) => problem.message)).toEqual([
      expect.stringContaining("selects plural forms on $name, a string"),
    ]);
  } finally {
    await project.close();
  }
});
