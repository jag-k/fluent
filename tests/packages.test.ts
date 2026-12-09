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
function l10n(dir: string, args: string[], runtime: "node" | "bun" = "node", env: Record<string, string> = {}) {
  let bin = dir;
  while (!existsSync(join(bin, "node_modules/.bin/l10n"))) bin = dirname(bin);
  const cli = join(bin, "node_modules/.bin/l10n");
  const locale = { LC_ALL: "C", LC_MESSAGES: "", LANG: "", LANGUAGE: "", L10N_LOCALE_DIR: "", ...env };
  const result = runtime === "bun" ? run("bun", ["--bun", cli, ...args], dir, locale) : run(cli, args, dir, locale);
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
    // No config read, nothing to do outside a Git repository: safe in `prepare`.
    expect(expectExit(join(dir, "empty"), 0, ["setup-git"])).toContain("not in a Git repository");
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

describe("the CLI in a git hook", () => {
  let dir = "";
  beforeAll(async () => {
    dir = await project("kit-hooks", { "@jag-k/fluent": tarball("fluent"), "@jag-k/fluent-kit": tarball("fluent-kit") }, {});
  });

  async function fixture(name: string, files: Record<string, string>) {
    const cwd = join(dir, name);
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(cwd, path)), { recursive: true });
      await writeFile(join(cwd, path), text);
    }
    return cwd;
  }

  test("uses Git-style locale preferences for CLI help and diagnostics", async () => {
    const cwd = await fixture("language", {
      "l10n.config.mjs": `export default {
        sourceLocale: "en", locales: ["en", "ru"], check: { unused: "off" },
        catalogues: { app: { files: (locale) => locale + ".ftl" } }
      };`,
      "en.ftl": "greeting = Hello\n",
      "ru.ftl": "greeting = Привет { $unknown }\n",
    });
    const language = { LC_ALL: "", LC_MESSAGES: "ru_RU.UTF-8", LANG: "en_US.UTF-8" };
    const russian = l10n(cwd, ["--help"], "node", language).output;
    expect(russian).toContain("Использование: l10n");
    expect(russian).toContain("l10n.config.{ts,mts,js,mjs}");
    expect(l10n(cwd, ["--help"], "node", { ...language, LC_ALL: "en_US.UTF-8" }).output).toContain("Usage: l10n");
    expect(l10n(cwd, ["--help"], "node", { ...language, LC_ALL: "C.UTF-8", LANGUAGE: "ru" }).output).toContain("Usage: l10n");
    expect(l10n(cwd, ["--help"], "node", { ...language, LC_ALL: "POSIX", LANGUAGE: "ru" }).output).toContain("Usage: l10n");
    expect(l10n(cwd, ["--help"], "node", { ...language, LC_MESSAGES: "", LANG: "ru_RU.UTF-8" }).output).toBe(russian);
    expect(l10n(cwd, ["--help"], "node", { ...language, LANGUAGE: "zz:ru:en" }).output).toBe(russian);
    expect(l10n(cwd, ["--help"], "node", { ...language, LANGUAGE: "en:ru" }).output).toContain("Usage: l10n");
    expect(l10n(cwd, ["--help"], "node", { ...language, LC_MESSAGES: "zz_ZZ.UTF-8" }).output).toContain("Usage: l10n");
    const check = l10n(cwd, ["check", "--summary"], "node", language);
    expect(check.code).toBe(1);
    expect(check.output).toContain("ошибка: ru.ftl:1: greeting: перевод использует $unknown");
    expect(check.output).toContain("[l10n] 1 предупреждение:");
    expect(check.output).toContain("перевод не отмечен: 1 (ru.ftl: 1)");
  });

  test("loads a third-party Fluent catalogue and falls back to the English source text", async () => {
    const catalogues = await fixture("external-language", { "fr.ftl": "cli-help = Utilisation : l10n\n" });
    const env = { LC_ALL: "", LANG: "fr_CA.UTF-8", L10N_LOCALE_DIR: catalogues };
    expect(l10n(dir, ["--help"], "node", env)).toMatchObject({ code: 0, stdout: "Utilisation : l10n\n" });
    const error = l10n(dir, ["unknown"], "node", env);
    expect(error.code).toBe(2);
    expect(error.output).toContain('unknown command "unknown"');
  });

  test("summarizes by kind and file, and keeps errors and the verbose default", async () => {
    const cwd = await fixture("output", {
      "l10n.config.mjs": `export default {
        sourceLocale: "en", locales: ["en", "ru"], check: { unused: "off" },
        catalogues: { app: { files: (locale) => locale + "/*.ftl" } }
      };`,
      "en/app.ftl": "# l10n-todo\nhello = Hello\n# l10n-todo\nbye = Bye\n",
      "ru/one.ftl": "hello = Привет\nold = Старое\n",
      "ru/two.ftl": "bye = Пока { $unknown }\n",
    });
    const verbose = expectExit(cwd, 1, ["check"]);
    expect(verbose).toContain("hello: l10n-todo left");
    expect(verbose).toContain("old: obsolete");
    const summary = expectExit(cwd, 1, ["check", "--summary"]);
    expect(summary).toContain("error: ru/two.ftl:1: bye: the translation uses $unknown");
    expect(summary).toContain("5 warning(s)");
    expect(summary).toContain("l10n-todo left: 2 (en/app.ftl: 2)");
    expect(summary).toContain("not stamped: 2 (ru/one.ftl: 1, ru/two.ftl: 1)");
    expect(summary).toContain("obsolete: 1 (ru/one.ftl: 1)");
    expect(summary).not.toContain("hello: not stamped");

    const config = join(cwd, "l10n.config.mjs");
    await writeFile(config, (await readFile(config, "utf8")).replace('unused: "off"', 'unused: "off", output: "summary"'));
    expect(expectExit(cwd, 1, ["check"])).toBe(summary);
    expect(expectExit(cwd, 1, ["check", "--verbose"])).toBe(verbose);
    expect(expectExit(cwd, 2, ["check", "--verbose", "--summary"])).toContain("choose one");
  });

  test("compares staged entries with HEAD or the working tree with a ref", async () => {
    const cwd = await fixture("git", {
      "app/l10n.config.mjs": `export default {
        sourceLocale: "en", locales: ["en", "ru"], check: { unused: "off" },
        catalogues: { app: { files: (locale) => locale + "/*.ftl" } }
      };`,
      "app/en/app.ftl": "first = First\nsecond = Second\nthird = Third\nfourth = Fourth\n",
      "app/ru/app.ftl": "first = Один\nsecond = Два\nthird = Три { $unknown }\n",
      "app/ru/extra.ftl": "fourth = Четыре\n",
    });
    const app = join(cwd, "app");
    ok("git", ["init", "-q"], cwd);
    ok("git", ["add", "app"], cwd);
    expect(expectExit(app, 1, ["check", "--changed"])).toContain("first: not stamped");
    const treeId = ok("git", ["write-tree"], cwd).trim();
    const initial = ok("git", ["-c", "user.email=test@example.com", "-c", "user.name=Test", "commit-tree", treeId, "-m", "Initial"], cwd).trim();
    ok("git", ["update-ref", "HEAD", initial], cwd);
    expect(expectExit(app, 1, ["check", "--changed"])).toContain("4 other warning(s): not stamped: 4");

    const path = join(app, "ru/app.ftl");
    const staged = "# Review note\nfirst = Один\n\nsecond = Два\nthird = Три { $unknown }\n";
    await writeFile(path, staged);
    ok("git", ["add", "app/ru/app.ftl"], cwd);
    await writeFile(path, staged.replace("second = Два", "second = Двое"));
    await writeFile(join(app, "ru/new.ftl"), "old = Старое\n");
    const index = expectExit(app, 1, ["check", "--changed", "--config", "l10n.config.mjs"]);
    expect(index).toContain("first: not stamped");
    expect(index).not.toContain("second: not stamped");
    expect(index).not.toContain("old: obsolete");
    expect(index).toContain("error: ru/app.ftl:5: third: the translation uses $unknown");
    expect(index.match(/other warning\(s\)/g)).toHaveLength(1);
    expect(index).toContain("4 other warning(s): not stamped: 3, obsolete: 1");

    const tree = expectExit(cwd, 1, ["check", "--changed=HEAD", "--config", "app/l10n.config.mjs"]);
    expect(tree).toContain("first: not stamped");
    expect(tree).toContain("second: not stamped");
    expect(tree).toContain("old: obsolete");
    expect(tree).not.toContain("fourth: not stamped");
    expect(tree).toContain("2 other warning(s): not stamped: 2");
    expect(expectExit(app, 2, ["check", "--changed=no-such-ref"])).toContain("--changed:");
  });

  test("stamps only reviewed ids and validates every id before writing", async () => {
    const original = "### Translations\r\n\r\n# Keep this note\r\nfirst  = Один\r\nsecond  = Два  \r\n";
    const cwd = await fixture("stamp", {
      "l10n.config.mjs": `export default {
        sourceLocale: "en", locales: ["en", "ru"], catalogues: { app: { files: (locale) => locale + ".ftl" } }
      };`,
      "en.ftl": "first = First\nsecond = Second\nthird = Third\n",
      "ru.ftl": original,
    });
    const path = join(cwd, "ru.ftl");
    expect(expectExit(cwd, 1, ["stamp", "ru", "first", "third", "unknown"])).toContain("third, unknown");
    expect(await readFile(path, "utf8")).toBe(original);
    expect(expectExit(cwd, 2, ["stamp", "ru", "first", "--all"])).toContain("--all and message ids");
    expect(expectExit(cwd, 0, ["stamp", "ru", "first"])).toContain("stamped: ru.ftl");
    const stamped = original.replace("first  =", "# en: First\r\nfirst  =");
    expect(await readFile(path, "utf8")).toBe(stamped);
    expect(expectExit(cwd, 0, ["stamp", "ru", "first"])).toContain("stamped: nothing");
    expect(expectExit(cwd, 0, ["stamp", "ru"])).toContain("warn: [l10n] stamping 1 translation(s) in ru");
    expect(await readFile(path, "utf8")).toBe(stamped.replace("second  =", "# en: Second\r\nsecond  ="));
    expect(expectExit(cwd, 0, ["stamp", "ru", "--all"])).toContain("[l10n] stamping 0 translation(s) in ru");
  });

  test("extract refreshes translation context and marks source changes under the same id", async () => {
    const code = `import { t } from "./l10n.js";
export const page = (name) => [
  t({ id: "reviewed", msg: "Hello, { $name }", comment: "A page heading." }, { name }),
  t({ id: "draft", msg: "Continue" }),
];
`;
    const cwd = await fixture("translation-context", {
      "l10n.config.mjs": `import { code } from "@jag-k/fluent-kit";
      export default {
        sourceLocale: "en", locales: ["en", "ru"],
        catalogues: { app: {
          files: (locale) => locale + ".ftl",
          generate: { "en.ftl": [code({ include: ["src"], modules: { "./l10n.js": { t: ["t"] } } })] }
        } }
      };`,
      "src/page.js": code,
      "ru.ftl": "## Интерфейс\r\n\r\n# Заметка переводчика\r\nreviewed  = Привет, { $name }\r\n\r\ndraft  = Дальше\r\n",
    });
    const path = join(cwd, "ru.ftl");
    const source = join(cwd, "src/page.js");
    expectExit(cwd, 0, ["extract"]);
    expectExit(cwd, 0, ["stamp", "ru", "reviewed"]);
    const stamped = await readFile(path, "utf8");
    expect(stamped).toContain("# @note: A page heading.\r\n# @vars: $name (unknown)\r\n# @used: src/page.js:3\r\n");
    expect(stamped).toContain("# Заметка переводчика\r\n# en: Hello, { $name }\r\nreviewed  = Привет, { $name }");
    expect(stamped).not.toContain("l10n-todo");
    expect(stamped).not.toContain("@code");

    const moved = "\n" + code.replace("A page heading.", "The main heading.");
    await writeFile(source, moved);
    expectExit(cwd, 0, ["extract"]);
    const movedContext = await readFile(path, "utf8");
    expect(movedContext).toContain("# @note: The main heading.");
    expect(movedContext).toContain("# @used: src/page.js:4");
    expect(movedContext).not.toContain("l10n-todo");

    await writeFile(source, moved.replace("Hello, ", "Welcome, ").replace("Continue", "Next"));
    const preview = expectExit(cwd, 1, ["extract", "--check"]);
    expect(preview).toContain("ru.ftl: out of date");
    expect(await readFile(path, "utf8")).toBe(movedContext);
    expectExit(cwd, 0, ["extract"]);
    const stale = await readFile(path, "utf8");
    expect(stale).toContain("# en: Hello, { $name }\r\n# l10n-todo\r\nreviewed  = Привет, { $name }");
    expect(stale).toContain("# l10n-todo\r\ndraft  = Дальше");
    expect(stale).toContain("## Интерфейс");
    expect(stale).not.toContain("# en: Welcome");
    expect(expectExit(cwd, 1, ["check"])).toContain("reviewed: the source changed since it was translated");
    expectExit(cwd, 0, ["extract", "--check"]);
    expectExit(cwd, 0, ["stamp", "ru", "reviewed"]);
    const reviewed = await readFile(path, "utf8");
    expect(reviewed).toContain("# en: Welcome, { $name }\r\nreviewed  = Привет, { $name }");
    expect(reviewed.match(/l10n-todo/g)).toHaveLength(1);
    expect(reviewed).toContain("# l10n-todo\r\ndraft  = Дальше");
    expectExit(cwd, 0, ["check"]);
  });

  test("previews and prunes obsolete translations and opted-in unused source messages", async () => {
    const source = "### Source\r\n\r\n# Note on the old entry\r\nunused = Old\r\n    .title = Old title\r\n\r\nkeep  = Keep\r\n";
    const translation = "## Translations\n\n# en: Deleted\n# Note\ngone = Старое\n# en: Old\nunused = Было\nkeep  = Оставить\n-term = Термин\n";
    const cwd = await fixture("prune", {
      "l10n.config.mjs": `import { code, types } from "@jag-k/fluent-kit";
      export default {
        sourceLocale: "en", locales: ["en", "ru"], check: { unused: "off" },
        catalogues: {
          app: {
            files: { en: ["en/app.ftl", "en/generated.ftl"], ru: "ru/app.ftl" }, check: { unused: "error" },
            generate: { "en/generated.ftl": [code({ include: ["src"], modules: { "./l10n.js": { t: ["t"] } } })] },
            outputs: [types("types.d.ts")], external: [{ en: "en/terms.ftl", ru: "ru/terms.ftl" }],
          },
          retained: { files: (locale) => locale + "/retained.ftl" },
        }
      };`,
      "src/page.js": 'import { t } from "./l10n.js";\nexport const page = () => t.byId("keep");\n',
      "en/app.ftl": source,
      "en/generated.ftl": "generated = Generated\n",
      "en/retained.ftl": "retained = Retained\n",
      "ru/retained.ftl": "retained = Оставлено\n",
      "ru/app.ftl": translation,
      "ru/terms.ftl": "-external = Общий термин\n",
    });
    const dry = expectExit(cwd, 0, ["prune", "--dry-run"]);
    expect(dry).toContain("would remove en/app.ftl: unused (unused)");
    expect(dry).toContain("would remove ru/app.ftl: gone (obsolete)");
    expect(dry).toContain("would remove ru/app.ftl: unused (obsolete)");
    expect(await readFile(join(cwd, "en/app.ftl"), "utf8")).toBe(source);
    expect(await readFile(join(cwd, "ru/app.ftl"), "utf8")).toBe(translation);
    expect(existsSync(join(cwd, "types.d.ts"))).toBe(false);
    expect(expectExit(cwd, 0, ["prune"])).toBe(dry.replaceAll("would remove", "removed"));
    expect(await readFile(join(cwd, "en/app.ftl"), "utf8")).toBe("### Source\r\n\r\n\r\nkeep  = Keep\r\n");
    expect(await readFile(join(cwd, "ru/app.ftl"), "utf8")).toBe("## Translations\n\nkeep  = Оставить\n-term = Термин\n");
    expect(await readFile(join(cwd, "en/generated.ftl"), "utf8")).toBe("generated = Generated\n");
    expect(await readFile(join(cwd, "en/retained.ftl"), "utf8")).toBe("retained = Retained\n");
    expect(await readFile(join(cwd, "ru/terms.ftl"), "utf8")).toBe("-external = Общий термин\n");
    expect(expectExit(cwd, 0, ["prune"])).toContain("nothing to prune");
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
