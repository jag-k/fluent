import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { messageId } from "@jag-k/fluent";
import { code, defineConfig } from "@jag-k/fluent-kit";
import { Project } from "../src/project";
import { write } from "./write";

/** `used`: what the source catalogue lists in `@used`, and translations copy from there. */
const temp = mkdtempSync(join(tmpdir(), "l10n-used-"));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

const app = `import { t } from "./l10n";\nexport const a = () => t("Hello");\nexport const b = () => t("Hello");\n`;

async function setup(name: string, used: "file" | "none") {
  const root = join(temp, name);
  await write(join(root, "src/l10n.ts"), "export declare const t: (...args: unknown[]) => string;\n");
  await write(join(root, "src/app.ts"), app);
  await write(join(root, "src/menu.ts"), `import { t } from "./l10n";\nexport const m = () => t("Hello");\n`);
  await write(join(root, "locales/ru/app.ftl"), `# @used: src/app.ts:2\n${messageId("Hello")} = Привет\n`);
  const config = defineConfig({
    sourceLocale: "en",
    locales: ["en", "ru"],
    used,
    catalogues: {
      app: {
        files: (locale) => `locales/${locale}/app.ftl`,
        generate: { "locales/en/app.ftl": [code({ include: ["src"], exclude: ["src/l10n.ts"], modules: { "./l10n": { t: ["t"] } } })] },
      },
    },
  });
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  return { root, project: new Project(config, root), read };
}

test('used: "file" in the source catalogue and its translations; moving code changes neither', async () => {
  const { root, project, read } = await setup("file", "file");
  try {
    expect((await project.extract()).problems).toEqual([]);
    expect(read("locales/en/app.ftl")).toContain("# @used: src/app.ts, src/menu.ts\n");
    expect(read("locales/ru/app.ftl")).toContain("# @used: src/app.ts, src/menu.ts\n");
    await write(join(root, "src/app.ts"), `\n\n${app}`);
    expect((await project.extract()).changed).toEqual([]);
  } finally {
    await project.close();
  }
});

test('used: "none": no @used in the source, the translation drops its old one', async () => {
  const { project, read } = await setup("none", "none");
  try {
    expect((await project.extract()).problems).toEqual([]);
    expect(read("locales/en/app.ftl")).not.toContain("@used");
    expect(read("locales/ru/app.ftl")).toBe(`${messageId("Hello")} = Привет\n`);
  } finally {
    await project.close();
  }
});
