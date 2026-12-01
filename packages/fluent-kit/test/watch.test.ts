import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { write } from "./write";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { code, defineConfig } from "@jag-k/fluent-kit";
import { Project } from "../src/project";

/** `l10n extract --watch`: a run that fails doesn't end the watching. */
let root = "";
const config = defineConfig({
  sourceLocale: "en",
  locales: ["en"],
  catalogues: { app: { files: (l) => `locales/${l}.ftl`, generate: { "locales/en.ftl": [code({ include: ["src"], modules: { "./l10n": { t: ["t"] } } })] } } },
});
const app = (text: string) => `import { t } from "./l10n";\nexport const a = () => t("${text}");\n`;
const catalogue = () => (existsSync(join(root, "locales/en.ftl")) ? readFileSync(join(root, "locales/en.ftl"), "utf8") : "");

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "l10n-watch-"));
  await write(join(root, "src/app.ts"), app("One"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("a failed run is reported, the next change is extracted again", async () => {
  const warnings = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const project = new Project(config, root, { types: false });
  const runs: string[][] = [];
  const stop = project.watch(({ changed }) => runs.push(changed));
  try {
    // The catalogue can't be written: a folder in its place.
    mkdirSync(join(root, "locales/en.ftl"), { recursive: true });
    writeFileSync(join(root, "src/app.ts"), app("Two"));
    await expect.poll(() => warnings.mock.calls.flat().join(" "), { timeout: 5000 }).toContain("extract --watch");
    rmSync(join(root, "locales/en.ftl"), { recursive: true });
    writeFileSync(join(root, "src/app.ts"), app("Three"));
    await expect.poll(catalogue, { timeout: 5000 }).toContain("Three");
    expect(runs.length).toBeGreaterThan(0);
  } finally {
    stop();
    await project.close();
    warnings.mockRestore();
  }
});
