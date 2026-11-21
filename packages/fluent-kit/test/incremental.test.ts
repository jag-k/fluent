import { afterAll, beforeAll, expect, test } from "vitest";
import { write } from "./write";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { code, defineConfig } from "@jag-k/fluent-kit";
import { Project } from "../src/project";

/**
 * `--watch` types again only the files whose text changed (`incremental`);
 * `--full` types every file on every run. A type changed through another
 * file shows the difference.
 */
let root = "";
const config = defineConfig({
  sourceLocale: "en",
  locales: ["en"],
  catalogues: {
    app: {
      files: (l) => `locales/${l}.ftl`,
      generate: { "locales/en.ftl": [code({ include: ["src"], exclude: ["src/l10n.ts", "src/kind.ts"], modules: { "./l10n": { t: ["t"] } } })] },
    },
  },
});

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "l10n-incremental-"));
  await write(
    join(root, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", types: [] },
      include: ["src/**/*.ts"],
    }),
  );
  await write(join(root, "src/l10n.ts"), "export declare const t: (...args: unknown[]) => string;\n");
  await write(join(root, "src/kind.ts"), "export type Count = number;\n");
  await write(
    join(root, "src/app.ts"),
    'import { t } from "./l10n";\nimport type { Count } from "./kind";\ndeclare const n: Count;\nexport const a = () => t("{ $n } items", { n });\n',
  );
}, 60_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

const vars = () => /@vars: (.*)/.exec(readFileSync(join(root, "locales/en.ftl"), "utf8"))?.[1];

test("incremental keeps an unchanged file's types; full asks again", async () => {
  const incremental = new Project(config, root, { incremental: true });
  const full = new Project(config, root, { incremental: false });
  try {
    await incremental.extract();
    expect(vars()).toBe("$n (number)");
    // The type changes in another file; app.ts itself is unchanged.
    writeFileSync(join(root, "src/kind.ts"), 'export type Count = "few" | "many";\n');
    await incremental.refreshTypes([join(root, "src/kind.ts")]);
    await incremental.extract();
    expect(vars()).toBe("$n (number)");
    await full.extract();
    expect(vars()).toBe('$n ("few" | "many")');
  } finally {
    await incremental.close();
    await full.close();
  }
}, 60_000);
