import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build as esbuild } from "esbuild";
import { build as viteBuild, createServer } from "vite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import fluentEsbuild from "../src/esbuild";
import fluentVite from "../src/vite";
import { write } from "./write";

/**
 * The bundler plugin end to end on a small project: extraction at a build's
 * start and after a file changes in a dev server, the catalogues as virtual
 * modules, `check` at the end of a build. TypeScript typing is off (`types:
 * false`): the CLI tests cover it, and it makes these fast.
 */
let root = "";

/** A config with no imports (the project lives in a temporary folder): what `defineConfig` returns, written out. */
const config = `export default {
  sourceLocale: "en",
  locales: ["en", "ru"],
  catalogues: {
    app: {
      files: (l) => \`locales/\${l}/*.ftl\`,
      generate: { "locales/en/app.ftl": [{ kind: "code", include: ["src"], modules: { "./l10n": { t: ["t"] } } }] },
      fromCode: ["locales/en/app.ftl"],
    },
  },
};
`;
const main = (extra = "") => `import { t } from "./l10n";
import { loadCatalogue, locales } from "virtual:fluent/app";
export const texts = () => [t({ id: "hello", msg: "Hello" })${extra}];
export const ru = () => loadCatalogue("ru");
export { locales };
`;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "fluent-plugin-"));
  await write(join(root, "l10n.config.ts"), config);
  await write(join(root, "src/l10n.ts"), "export const t = (message: unknown, args?: unknown): string => String(message ?? args);\n");
  await write(join(root, "src/main.ts"), main());
  await write(join(root, "locales/ru/app.ftl"), "hello = Привет\n");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const source = () => readFileSync(join(root, "locales/en/app.ftl"), "utf8");

const libBuild = (plugin: ReturnType<typeof fluentVite>) =>
  viteBuild({
    root,
    logLevel: "silent",
    configFile: false,
    plugins: [plugin],
    build: { write: false, lib: { entry: resolve(root, "src/main.ts"), formats: ["es"], fileName: "main" } },
  });

test("vite build with write: extracts at the start, bundles each locale's catalogue as its own chunk", async () => {
  const result = await libBuild(fluentVite({ types: false, write: true }));
  expect(source()).toContain("hello = Hello");
  const output = (Array.isArray(result) ? result : [result]).flatMap((item) => ("output" in item ? item.output : []));
  const chunks = output.map((chunk) => ("code" in chunk ? chunk.code : ""));
  expect(chunks.filter((code) => code.includes("Привет"))).toHaveLength(1);
  expect(chunks.find((code) => code.includes("Привет"))).not.toContain("loadCatalogue");
});

test("by default a build only checks: out-of-date catalogues fail it, nothing is written", async () => {
  await expect(libBuild(fluentVite({ types: false }))).rejects.toThrow(/l10n check: \d+ error/);
  expect(existsSync(join(root, "locales/en/app.ftl"))).toBe(false);
  await libBuild(fluentVite({ types: false, write: true }));
  await libBuild(fluentVite({ types: false }));
});

test("check fails the build when a translation is missing; warn only reports", async () => {
  await write(join(root, "src/main.ts"), main(', t({ id: "bye", msg: "Bye" })'));
  await expect(libBuild(fluentVite({ types: false, write: true }))).rejects.toThrow(/l10n check: 1 error/);
  expect(source()).toContain("bye = Bye");
  await libBuild(fluentVite({ types: false, check: "warn" }));
});

test("a call's error stops the build at its file and line", async () => {
  await write(join(root, "src/main.ts"), `${main()}export const dynamic = (name: string) => t(\`Hi \${name}\`);\n`);
  const error = await libBuild(fluentVite({ types: false, write: true })).then(
    () => undefined,
    (caught: unknown) => caught,
  );
  expect(String(error)).toMatch(/the text must be a literal/);
  expect(JSON.stringify(error)).toMatch(/"line":6/);
});

test("vite build --watch: a rebuild reports instead of failing, the watcher's close ends the project", async () => {
  await write(join(root, "src/main.ts"), main(', t({ id: "bye", msg: "Bye" })'));
  const watcher = (await viteBuild({
    root,
    logLevel: "silent",
    configFile: false,
    plugins: [fluentVite({ types: false, write: true })],
    build: { write: false, watch: {}, lib: { entry: resolve(root, "src/main.ts"), formats: ["es"], fileName: "main" } },
  })) as unknown as { on(event: "event", listener: (event: { code: string; error?: unknown }) => void): void; close(): Promise<void> };
  const events: string[] = [];
  watcher.on("event", (event) => {
    events.push(event.code);
    if ("result" in event) void (event as { result?: { close?: () => Promise<void> } }).result?.close?.();
  });
  await expect.poll(() => events, { timeout: 10_000 }).toContain("END");
  expect(events).not.toContain("ERROR");
  expect(source()).toContain("bye = Bye");
  await watcher.close();
});

test("vite dev server: a changed file is extracted again", async () => {
  const server = await createServer({
    root,
    logLevel: "silent",
    configFile: false,
    plugins: [fluentVite({ types: false, write: true })],
    server: { middlewareMode: true, ws: false },
  });
  try {
    await server.pluginContainer.buildStart({});
    await server.transformRequest("/src/main.ts");
    expect(source()).not.toContain("Later");
    writeFileSync(join(root, "src/main.ts"), main(', t({ id: "later", msg: "Later" })'));
    server.moduleGraph.invalidateAll();
    await server.transformRequest("/src/main.ts");
    await expect.poll(source, { timeout: 5000 }).toContain("later = Later");
    const catalogue = await server.ssrLoadModule("virtual:fluent/app");
    expect(catalogue.locales).toEqual(["en", "ru"]);
    expect((await catalogue.loadCatalogue("ru")).resources.join()).toContain("Привет");
    // A regional or differently written tag gets the catalogue's locale; an unknown one the source's.
    expect([catalogue.localeFor("ru-RU"), catalogue.localeFor("RU_ru"), catalogue.localeFor("de-AT"), catalogue.localeFor("")]).toEqual([
      "ru",
      "ru",
      "en",
      "en",
    ]);
    expect((await catalogue.loadCatalogue("ru-RU")).locale).toBe("ru");
  } finally {
    await server.close();
  }
});

test("vite dev server: a failed extraction is reported, the next change is extracted again", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const server = await createServer({
    root,
    logLevel: "silent",
    configFile: false,
    plugins: [fluentVite({ types: false, write: true })],
    server: { middlewareMode: true, ws: false },
  });
  const change = async (extra: string) => {
    writeFileSync(join(root, "src/main.ts"), main(extra));
    server.moduleGraph.invalidateAll();
    await server.transformRequest("/src/main.ts");
  };
  try {
    await server.pluginContainer.buildStart({});
    await server.transformRequest("/src/main.ts");
    // The catalogue can't be written: a folder in its place.
    rmSync(join(root, "locales/en/app.ftl"));
    mkdirSync(join(root, "locales/en/app.ftl"));
    await change(', t({ id: "first", msg: "First" })');
    await expect.poll(() => errors.mock.calls.length, { timeout: 5000 }).toBeGreaterThan(0);
    rmSync(join(root, "locales/en/app.ftl"), { recursive: true });
    await change(', t({ id: "second", msg: "Second" })');
    await expect.poll(() => (existsSync(join(root, "locales/en/app.ftl")) ? source() : ""), { timeout: 5000 }).toContain("second = Second");
  } finally {
    await server.close();
    errors.mockRestore();
  }
});

test("esbuild: the same plugin, the catalogue inlined into the bundle", async () => {
  const result = await esbuild({
    absWorkingDir: root,
    entryPoints: ["src/main.ts"],
    bundle: true,
    format: "esm",
    charset: "utf8",
    write: false,
    logLevel: "silent",
    plugins: [fluentEsbuild({ root, types: false, write: true })],
  });
  expect(source()).toContain("hello = Hello");
  expect(result.outputFiles.map((file) => file.text).join()).toContain("Привет");
});

const hasBun = spawnSync("bun", ["--version"]).status === 0;

test.skipIf(!hasBun)("Bun.build: the same plugin", async () => {
  const plugin = resolve(import.meta.dirname, "../src/bun.ts");
  await write(
    join(root, "build.ts"),
    `import fluent from ${JSON.stringify(plugin)};
const result = await Bun.build({ entrypoints: ["src/main.ts"], plugins: [fluent({ root: ${JSON.stringify(root)}, types: false, write: true })] });
if (!result.success) throw new AggregateError(result.logs);
console.log((await Promise.all(result.outputs.map((output) => output.text()))).join());
`,
  );
  const run = spawnSync("bun", ["--conditions=@jag-k/source", "build.ts"], { cwd: root, encoding: "utf8" });
  expect(run.status, run.stderr).toBe(0);
  expect(run.stdout).toContain("Привет");
  expect(source()).toContain("hello = Hello");
});
