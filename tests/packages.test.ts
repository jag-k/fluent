/**
 * The packed packages as a user gets them (`pnpm test:packages`): each tarball
 * installed with npm into its own project outside this repository (only what
 * it needs beside it), then the READMEs' quickstarts run end to end: the
 * runtime under Node, the CLI on a TypeScript and a plain JavaScript project
 * (under Node, and under Bun when it is there), the Hono binding.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const root = resolve(import.meta.dirname, "..");
let temp = "";
const tarballs: Record<string, string> = {};
const tarball = (name: string) => `file:${tarballs[name]}`;

/** Runs a command; its exit code and output (stdout + stderr). */
function run(command: string, args: string[], cwd: string, env: Record<string, string> = {}) {
  const result = spawnSync(command, args, { cwd, env: { ...process.env, ...env }, encoding: "utf8" });
  if (result.error) throw result.error;
  return { code: result.status ?? 1, output: `${result.stdout}${result.stderr}`, stdout: result.stdout };
}
function ok(command: string, args: string[], cwd: string, env: Record<string, string> = {}) {
  const result = run(command, args, cwd, env);
  if (result.code !== 0) throw new Error(`${command} ${args.join(" ")}: exit ${result.code}\n${result.output}`);
  return result.stdout;
}

/** A fresh project with these files and dependencies, installed with npm. */
async function project(name: string, dependencies: Record<string, string>, files: Record<string, string>): Promise<string> {
  const dir = join(temp, name);
  for (const [path, text] of Object.entries({ "package.json": JSON.stringify({ private: true, type: "module", dependencies }), ...files })) {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), text);
  }
  ok("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"], dir);
  return dir;
}

/** The CLI (the project's `node_modules/.bin/l10n`, looked up from `dir`): its exit code and output; never a stack trace. */
function l10n(dir: string, args: string[], runtime: "node" | "bun" = "node") {
  let bin = dir;
  while (!existsSync(join(bin, "node_modules/.bin/l10n"))) bin = dirname(bin);
  const cli = join(bin, "node_modules/.bin/l10n");
  const result = runtime === "bun" ? run("bun", ["--bun", cli, ...args], dir) : run(cli, args, dir);
  expect(result.output, `l10n ${args.join(" ")} printed a stack trace`).not.toMatch(/^\s+at /m);
  return result;
}
function expectExit(dir: string, code: number, args: string[], runtime: "node" | "bun" = "node"): string {
  const result = l10n(dir, args, runtime);
  expect(result.code, `l10n ${args.join(" ")}:\n${result.output}`).toBe(code);
  return result.output;
}

const appConfig = (ext: "ts" | "js", withTypes: boolean) => `import { code, defineConfig${withTypes ? ", types" : ""} } from "@jag-k/fluent-kit";

export default defineConfig({
  sourceLocale: "en",
  locales: ["en", "ru"],
  catalogues: {
    app: {
      files: (locale) => \`locales/\${locale}/*.ftl\`,
      generate: {
        "locales/en/app.ftl": [code({ include: ["src"], modules: { "./l10n.${ext}": { t: ["t"], msg: ["msg"] } } })],
      },${withTypes ? `\n      outputs: [types("types/l10n.d.ts")],` : ""}
    },
  },
});
`;

/** `src/l10n`: the app's `t` over the catalogue of the language asked for. */
const appL10n = `import { readdirSync, readFileSync } from "node:fs";
import { createTranslator, L10n } from "@jag-k/fluent";
export { msg } from "@jag-k/fluent";

const locale = process.env.APP_LOCALE ?? "en";
const read = (lng) => {
  const dir = new URL(\`../locales/\${lng}/\`, import.meta.url);
  try {
    return readdirSync(dir).filter((file) => file.endsWith(".ftl")).map((file) => readFileSync(new URL(file, dir), "utf8"));
  } catch {
    return [];
  }
};
export const t = createTranslator(new L10n({ locale, sourceLocale: "en", resources: read(locale) }));
`;

const appCode = `import { msg, t } from "./l10n.EXT";

const greeting = msg("Hello, { $name }!");
export function render(count) {
  return [
    t(greeting, { name: "Ada" }),
    t("{ $count ->\\n  [one] One file\\n *[other] { $count } files\\n}", { count }),
  ].join("\\n");
}
console.log(render(Number(process.argv[2] ?? 1)));
`;

/** A Russian translation of what extract wrote: the ids from the source catalogue, the texts replaced. */
async function translate(dir: string) {
  const source = await readFile(join(dir, "locales/en/app.ftl"), "utf8");
  const ids = [...source.matchAll(/^([a-z][\w-]*) =/gm)].map((match) => match[1]);
  expect(ids, source).toHaveLength(2);
  const [hello, files] = ids;
  await mkdir(join(dir, "locales/ru"), { recursive: true });
  await writeFile(
    join(dir, "locales/ru/app.ftl"),
    `${hello} = Привет, { $name }!\n${files} = { $count ->\n    [one] { $count } файл\n    [few] { $count } файла\n   *[many] { $count } файлов\n}\n`,
  );
}

const hasBun = run("bun", ["--version"], root).code === 0;

beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), "fluent-packages-"));
  for (const name of ["fluent", "fluent-kit", "fluent-hono"]) {
    const out = join(temp, "packs", name);
    ok("pnpm", ["pack", "--pack-destination", out], join(root, "packages", name));
    const [file] = readdirSync(out).filter((path) => path.endsWith(".tgz"));
    if (!file) throw new Error(`no tarball for ${name}`);
    tarballs[name] = join(out, file);
  }
});
afterAll(async () => {
  if (temp) await rm(temp, { recursive: true, force: true });
});

test("the runtime alone, under Node: no tools, no Hono, no TypeScript", async () => {
  const dir = await project(
    "runtime",
    { "@jag-k/fluent": tarball("fluent") },
    {
      "test.mjs": `import { createTranslator, L10n, msg } from "@jag-k/fluent";
import { defineLayout, resourcesFor } from "@jag-k/fluent/layout";
const ru = new L10n({ locale: "ru", sourceLocale: "en", resources: ["greeting = Привет, { $name }!"] });
const t = createTranslator(ru);
const layout = defineLayout({ sourceLocale: "en", locales: ["en", "ru"], catalogues: { app: { files: (l) => \`locales/\${l}.ftl\` } } });
console.log([t({ id: "greeting", msg: "Hello, { $name }!" }, { name: "Ada" }), t(msg("Not translated")), resourcesFor(layout, "app", "ru").resources[0]].join("|"));
`,
    },
  );
  expect(ok("node", ["test.mjs"], dir).trim()).toBe("Привет, Ada!|Not translated|locales/ru.ftl");
  for (const unwanted of ["@jag-k/fluent-kit", "hono", "typescript", "oxc-parser"])
    expect(existsSync(join(dir, "node_modules", unwanted)), unwanted).toBe(false);
});

describe("the CLI on a TypeScript project", () => {
  let dir = "";
  beforeAll(async () => {
    dir = await project(
      "kit-ts",
      { "@jag-k/fluent": tarball("fluent"), "@jag-k/fluent-kit": tarball("fluent-kit"), typescript: "7.1.0-beta", "@types/node": "^24", vite: "^8.3.8" },
      {
        "tsconfig.json": JSON.stringify({
          compilerOptions: {
            strict: true,
            noEmit: true,
            target: "ES2023",
            module: "NodeNext",
            moduleResolution: "NodeNext",
            allowImportingTsExtensions: true,
            types: ["node"],
          },
          include: ["src", "types"],
        }),
        "l10n.config.ts": appConfig("ts", true),
        "src/l10n.ts": appL10n.replace("const read = (lng) =>", "const read = (lng: string): string[] =>"),
        "src/app.ts": appCode.replace("EXT", "ts").replace("render(count)", "render(count: number)"),
        "src/by-id.ts": `import { createTranslator, L10n } from "@jag-k/fluent";
const t = createTranslator<"app">(new L10n({ locale: "en", sourceLocale: "en" }));
export const ok = t.byId(ID, { name: "Ada" });
// @ts-expect-error: an id the catalogue doesn't have
export const missing = t.byId("nope");
`,
      },
    );
  });

  test("help, version, usage and config errors (exit 2)", async () => {
    expect(expectExit(dir, 0, ["--help"])).toContain("Usage: l10n");
    const { version } = JSON.parse(await readFile(join(root, "packages/fluent-kit/package.json"), "utf8"));
    expect(expectExit(dir, 0, ["-v"]).trim()).toBe(version);
    expect(expectExit(dir, 2, ["extract", "--nope"])).toContain('unknown option "--nope"');
    expect(expectExit(dir, 2, ["frobnicate"])).toContain('unknown command "frobnicate"');
    expect(expectExit(dir, 2, ["stamp"])).toContain("stamp needs a locale");
    expect(expectExit(dir, 2, ["--config", "missing.ts"])).toContain("config not found");
    await mkdir(join(dir, "empty"), { recursive: true });
    expect(expectExit(join(dir, "empty"), 2, ["check"])).toContain("no config");
  });

  test("extract, the .d.ts typing t.byId, check, stamp, run", async () => {
    expect(expectExit(dir, 1, ["extract", "--check"])).toContain("out of date");
    expectExit(dir, 0, ["extract"]);
    const source = await readFile(join(dir, "locales/en/app.ftl"), "utf8");
    expect(source).toContain("Hello, { $name }!");
    expect(await readFile(join(dir, "types/l10n.d.ts"), "utf8")).toContain('declare module "@jag-k/fluent"');
    expectExit(dir, 0, ["extract", "--check"]);
    const helloId = /^([a-z][\w-]*) = Hello/m.exec(source)?.[1];
    expect(helloId).toBeDefined();
    await writeFile(join(dir, "src/by-id.ts"), (await readFile(join(dir, "src/by-id.ts"), "utf8")).replace("ID", JSON.stringify(helloId)));
    ok(join(dir, "node_modules/.bin/tsc"), ["-p", "tsconfig.json"], dir);

    expect(expectExit(dir, 1, ["check"])).toContain("error:");
    await translate(dir);
    expectExit(dir, 0, ["stamp", "ru"]);
    expectExit(dir, 0, ["check"]);
    expect(ok("node", ["src/app.ts", "3"], dir, { APP_LOCALE: "ru" }).trim()).toBe("Привет, Ada!\n3 файла");
    expect(ok("node", ["src/app.ts", "1"], dir, { APP_LOCALE: "en" }).trim()).toBe("Hello, Ada!\nOne file");
  });

  test("the Vite plugin from the package: extraction and the catalogues as modules, typed by /client", async () => {
    await writeFile(
      join(dir, "vite.config.ts"),
      `import fluent from "@jag-k/fluent-kit/vite";\nexport default { plugins: [fluent({ check: "error" })], build: { lib: { entry: "src/catalogues.ts", formats: ["es"], fileName: "catalogues" } } };\n`,
    );
    await writeFile(
      join(dir, "src/catalogues.ts"),
      `/// <reference types="@jag-k/fluent-kit/client" />\nimport { l10nFrom } from "@jag-k/fluent";\nimport { loadCatalogue } from "virtual:fluent/app";\nexport const ru = async () => l10nFrom(await loadCatalogue("ru"), { sourceLocale: "en" });\n`,
    );
    ok(join(dir, "node_modules/.bin/tsc"), ["-p", "tsconfig.json"], dir);
    ok(join(dir, "node_modules/.bin/vite"), ["build", "--logLevel", "error"], dir);
    const chunks = readdirSync(join(dir, "dist"));
    const texts = await Promise.all(chunks.map((file) => readFile(join(dir, "dist", file), "utf8")));
    expect(texts.join()).toContain("Привет");
  });

  test.skipIf(!hasBun)("the same CLI under Bun", () => {
    expectExit(dir, 0, ["extract", "--check"], "bun");
    expectExit(dir, 0, ["check"], "bun");
  });
});

test.each(["7.0.2", "7.1.0-beta"])("TypeScript %s types a variable the expression's shape can't", async (version) => {
  const dir = await project(
    `kit-ts-${version}`,
    { "@jag-k/fluent": tarball("fluent"), "@jag-k/fluent-kit": tarball("fluent-kit"), typescript: version },
    {
      "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, noEmit: true, module: "NodeNext", moduleResolution: "NodeNext" }, include: ["src"] }),
      "l10n.config.ts": appConfig("ts", false),
      "src/l10n.ts": "export const t = (message: unknown, args?: unknown): string => String(message ?? args);\n",
      "src/app.ts": 'import { t } from "./l10n.ts";\nexport const files = (count: number) => t("{ $count } files", { count });\n',
    },
  );
  expectExit(dir, 0, ["extract"]);
  expect(await readFile(join(dir, "locales/en/app.ftl"), "utf8")).toContain("# @vars: $count (number)");
});

test("the CLI on plain JavaScript, no TypeScript installed, a .js config beside an ignored .mjs one", async () => {
  const dir = await project(
    "kit-js",
    { "@jag-k/fluent": tarball("fluent"), "@jag-k/fluent-kit": tarball("fluent-kit") },
    { "src/l10n.js": appL10n, "src/app.js": appCode.replace("EXT", "js") },
  );
  await writeFile(join(dir, "l10n.config.js"), appConfig("js", false));
  await writeFile(join(dir, "l10n.config.mjs"), "throw new Error('ignored: l10n.config.js comes first');\n");
  expect(expectExit(dir, 0, ["extract"])).toContain("using l10n.config.js; ignored l10n.config.mjs");
  expect(await readFile(join(dir, "locales/en/app.ftl"), "utf8")).toContain("Hello, { $name }!");
  await translate(dir);
  expectExit(dir, 0, ["stamp", "ru"]);
  expectExit(dir, 0, ["check"]);
  expect(ok("node", ["src/app.js", "5"], dir, { APP_LOCALE: "ru" }).trim()).toBe("Привет, Ada!\n5 файлов");
});

test("the Hono binding under Node, with only Hono beside it", async () => {
  const dir = await project(
    "hono",
    { "@jag-k/fluent": tarball("fluent"), "@jag-k/fluent-hono": tarball("fluent-hono"), hono: "^4.13.19" },
    {
      "test.mjs": `import { L10n } from "@jag-k/fluent";
import { createLocalized, renderParts } from "@jag-k/fluent-hono";
import { jsx } from "hono/jsx/dom/jsx-runtime";
const flat = (value) => (Array.isArray(value) ? value.flatMap(flat) : [value]);
const Localized = createLocalized(new L10n({ locale: "ru", sourceLocale: "en", resources: ["hint = Нажмите <key>Esc</key>"] }));
const out = Localized({ id: "hint", text: "Press <key>Esc</key>", elems: { key: jsx("kbd", {}) } });
const parts = flat(out.props.children);
console.log(parts[0] + "|" + parts[1].type + "|" + renderParts(["a"], {})[0]);
`,
    },
  );
  expect(ok("node", ["test.mjs"], dir).trim()).toBe("Нажмите |kbd|a");
});

test("pnpm links the packages' agent skills once approved", async () => {
  const dir = join(temp, "skills");
  const dependencies = Object.fromEntries(["fluent", "fluent-kit", "fluent-hono"].map((name) => [`@jag-k/${name}`, tarball(name)]));
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "package.json"), JSON.stringify({ name: "skills", private: true, dependencies: { ...dependencies, hono: "^4.13.19" } }));
  // The packages depend on each other by version: point those at the tarballs too (npm does it by itself, pnpm goes to the registry).
  await writeFile(
    join(dir, "pnpm-workspace.yaml"),
    `overrides:\n${Object.entries(dependencies)
      .map(([name, spec]) => `  "${name}": "${spec}"`)
      .join("\n")}\n`,
  );
  const agent = { CLAUDECODE: "1" };
  expect(ok("pnpm", ["install"], dir, agent)).toContain("Agent skills awaiting approval");
  ok("pnpm", ["approve", "--all"], dir, agent);
  ok("pnpm", ["install"], dir, agent);
  const linked = readdirSync(join(dir, ".claude/skills")).filter((name) => !name.startsWith("."));
  for (const skill of ["fluent-texts", "fluent-cli", "fluent-hono"])
    expect(
      linked.some((name) => name.endsWith(skill)),
      `${skill} in ${linked.join(", ")}`,
    ).toBe(true);
});
