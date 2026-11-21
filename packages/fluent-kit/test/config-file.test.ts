import { afterEach, describe, expect, test } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { code, defineConfig } from "../src/config";
import { ConfigError, configsIn, findConfig, Project } from "../src/project";

const config = `export default { sourceLocale: "en", locales: ["en"], catalogues: {} };\n`;
let dirs: string[] = [];
const dir = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), "fluent-config-"));
  dirs.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
};
afterEach(() => {
  for (const root of dirs) rmSync(root, { recursive: true, force: true });
  dirs = [];
});

describe("findConfig", () => {
  test("finds the one config of any supported name", () => {
    for (const name of ["l10n.config.ts", "l10n.config.mts", "l10n.config.js", "l10n.config.mjs"]) {
      const root = dir({ [name]: config });
      expect(findConfig(root)).toBe(join(root, name));
    }
  });

  test("none is a config error", () => {
    expect(() => findConfig(dir({}))).toThrow(ConfigError);
  });

  test("several: the first by priority (ts, mts, js, mjs), the rest listed", () => {
    const root = dir({ "l10n.config.mjs": config, "l10n.config.js": config, "l10n.config.mts": config });
    expect(findConfig(root)).toBe(join(root, "l10n.config.mts"));
    expect(configsIn(root)).toEqual(["l10n.config.mts", "l10n.config.js", "l10n.config.mjs"].map((name) => join(root, name)));
  });

  test("an explicit path is relative to the working directory and must exist", () => {
    const root = dir({ "config/fluent.ts": config });
    expect(findConfig(root, "config/fluent.ts")).toBe(join(root, "config/fluent.ts"));
    expect(() => findConfig(root, "missing.ts")).toThrow(/config not found/);
  });
});

describe("Project.load", () => {
  test("the config's folder is the root; a JS config works", async () => {
    const root = dir({ "nested/l10n.config.mjs": config });
    const project = await Project.load(root, { types: false }, "nested/l10n.config.mjs");
    expect(project.root).toBe(join(root, "nested"));
    await project.close();
  });

  test("a default export that isn't a config is a config error", async () => {
    const root = dir({ "l10n.config.js": "export default 42;\n" });
    await expect(Project.load(root, { types: false })).rejects.toThrow(/must be a config/);
  });

  test("a config that throws is a config error", async () => {
    const root = dir({ "l10n.config.js": "throw new Error('boom');\n" });
    await expect(Project.load(root, { types: false })).rejects.toThrow(/cannot load .*boom/);
  });
});

describe("defineConfig", () => {
  test("a file only code() fills joins fromCode (the run time leaves it out of the fallback)", () => {
    const defined = defineConfig({
      sourceLocale: "en",
      locales: ["en", "ru"],
      catalogues: {
        ui: {
          files: (l) => `locales/${l}/*.ftl`,
          fromCode: ["locales/en/old.ftl"],
          generate: {
            "locales/en/code.ftl": [code({ include: ["src"], modules: {} })],
            "locales/en/schema.ftl": [{ kind: "schema", read: () => [] }],
          },
        },
      },
    });
    expect(defined.catalogues.ui?.fromCode).toEqual(["locales/en/old.ftl", "locales/en/code.ftl"]);
  });
});
