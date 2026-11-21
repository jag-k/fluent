import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { write } from "./write";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { messageId } from "@jag-k/fluent";
import { code, defineConfig, types } from "@jag-k/fluent-kit";
import { Project } from "../src/project";
import { classify } from "../src/types";

/**
 * End to end in a temporary project: TypeScript types the variables,
 * extract writes the source catalogue and its `.d.ts`, check and stamp
 * work on the result.
 */
let root = "";

const files: Record<string, string> = {
  "tsconfig.json": JSON.stringify({
    compilerOptions: { strict: true, noEmit: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", types: [], jsx: "preserve" },
    include: ["src/**/*.ts"],
  }),
  "src/l10n.ts": `export declare class FluentNumber { value: number }
export declare const number: (value: number) => FluentNumber;
export declare const t: ((...args: unknown[]) => string) & { byId<I extends string>(id: I): string; has<I extends string>(id: I): boolean };
export declare const msg: (...args: unknown[]) => unknown;
`,
  "src/app.ts": `import { msg, number, t } from "./l10n";
declare const scan: { count: number; when: Date; app: string; kind: "female" | "male"; loose: any; mixed: string | number };
export function render() {
  // l10n: How many records.
  t({ id: "records", msg: "{ $count } records" }, { count: scan.count });
  t("Imported at { $when }", { when: scan.when });
  t("Where the { $app } data is", { app: scan.app });
  t("{ $kind } shared", { kind: scan.kind });
  t("Share { $part }", { part: number(0.5) });
  t("Loose { $loose }", { loose: scan.loose });
  t("Mixed { $mixed }", { mixed: scan.mixed });
  t("Missing { $nope }", {});
  t("Uses { -brand }");
  return msg({ id: "found-env", msg: "Folder from { $name }" });
}
`,
  "src/ids.ts": `import { t } from "./l10n";
declare const source: "env" | "dev"; declare const code: string;
export const ids = () => [t.byId(\`found-\${source}\`), t.has(\`found-\${code}\`)];
`,
  "src/locales/en/terms.ftl": "-brand = cheasy.chat\n",
  "src/locales/ru/terms.ftl": "-brand = cheasy.chat\n",
};

const config = defineConfig({
  sourceLocale: "en",
  locales: ["en", "ru"],
  check: { missing: "error", fallback: "error", todo: "warn", stale: "error" },
  catalogues: {
    app: {
      files: (l) => `src/locales/${l}/app.ftl`,
      generate: { "src/locales/en/app.ftl": [code({ include: ["src"], exclude: ["src/l10n.ts"], modules: { "./l10n": { t: ["t"], msg: ["msg"] } } })] },
      external: [(l) => `src/locales/${l}/terms.ftl`],
      outputs: [types("src/locales/app.d.ts")],
    },
  },
});

let project: Project;
let extracted: Awaited<ReturnType<Project["extract"]>>;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "l10n-tools-"));
  for (const [path, text] of Object.entries(files)) {
    const full = join(root, path);
    await write(full, text);
  }
  project = new Project(config, root);
  extracted = await project.extract();
}, 60_000);

afterAll(async () => {
  await project.close();
  rmSync(root, { recursive: true, force: true });
});

const source = () => readFileSync(join(root, "src/locales/en/app.ftl"), "utf8");

describe("variable types from TypeScript", () => {
  test("number, Date, string, union of literals, a wrapper", () => {
    const text = source();
    expect(text).toContain("# @vars: $count (number)");
    expect(text).toContain("# @vars: $when (date)");
    expect(text).toContain("# @vars: $app (string)");
    expect(text).toContain('# @vars: $kind ("female" | "male")');
    expect(text).toContain("# @vars: $part (number)");
  });

  test("any and string | number are errors at the call; a variable the call doesn't pass too", () => {
    const messages = extracted.problems.map((problem) => `${problem.where} ${problem.message}`);
    expect(messages.some((line) => line.startsWith("src/app.ts:10") && line.includes("$loose is any"))).toBe(true);
    expect(messages.some((line) => line.startsWith("src/app.ts:11") && line.includes("$mixed is string | number"))).toBe(true);
    expect(messages.some((line) => line.startsWith("src/app.ts:12") && line.includes("doesn't pass"))).toBe(true);
  });

  test("msg() definitions: types from the FTL (none here)", () => {
    expect(source()).toContain("# @vars: $name (unknown)");
  });

  test("classify", () => {
    expect(classify("1 | 2")).toEqual({ kind: "number" });
    expect(classify('"b" | "a"')).toEqual({ kind: "string", values: ["a", "b"] });
    expect(classify("`id-${string}`")).toEqual({ kind: "string" });
    expect(classify("unknown")).toBeUndefined();
    expect(classify("boolean")).toBeUndefined();
  });
});

describe("extract", () => {
  test("the note, the place, the code hash; idempotent", async () => {
    expect(source()).toContain("# @note: How many records.\n# @vars: $count (number)\n# @used: src/app.ts:5\n");
    const again = await project.extract();
    expect(again.changed).toEqual([]);
    expect((await project.extract(true)).problems.filter((problem) => problem.message.includes("out of date"))).toEqual([]);
  });

  test("t.byId templates typed by TS: a union's members are ids the source must have, a string part an error", async () => {
    const dts = readFileSync(join(root, "src/locales/app.d.ts"), "utf8");
    expect(dts).not.toContain("[id:");
    const problems = (await project.check()).map((problem) => `${problem.where} ${problem.message}`);
    expect(problems).toContain("src/ids.ts:3 found-dev: the code asks for it, no source catalogue has it");
    expect(problems.some((line) => line.startsWith("src/ids.ts:3 `found-${string}`: not a literal id"))).toBe(true);
    expect(problems.some((line) => line.includes("found-env: the code asks"))).toBe(false);
  });

  test(".d.ts for t.byId", () => {
    const dts = readFileSync(join(root, "src/locales/app.d.ts"), "utf8");
    expect(dts).toContain('"records": { "count": number | FluentNumber };');
    expect(dts).toContain(`"${messageId("Uses { -brand }")}": Record<never, never>;`);
  });

  test("--check reports a changed code text without writing", async () => {
    const app = join(root, "src/app.ts");
    const before = readFileSync(app, "utf8");
    writeFileSync(app, before.replace('"{ $count } records"', '"{ $count } entries"'));
    const { problems } = await project.extract(true);
    expect(problems.some((problem) => problem.message.includes("out of date"))).toBe(true);
    expect(source()).toContain("records = { $count } records");
    writeFileSync(app, before);
  });
});

describe("check and stamp", () => {
  const ru = () => join(root, "src/locales/ru/app.ftl");

  test("missing translations, todo left, a missing message whose source needs terms", async () => {
    writeFileSync(ru(), "");
    const problems = await project.check();
    const text = problems.map((problem) => `${problem.level} ${problem.message}`);
    expect(text).toContain("error records: missing");
    expect(text.some((line) => line.startsWith("warn records: l10n-todo left"))).toBe(true);
    expect(text).toContain(`error ${messageId("Uses { -brand }")}: missing (its source needs more than the code's text: terms or a refinement)`);
  });

  test("translation problems: an extra variable, a plural on a string, select keys vs the union, unknown term, tags, obsolete", async () => {
    writeFileSync(
      ru(),
      `records = { $count } записей { $extra }
${messageId("Where the { $app } data is")} = { $app ->
    [one] одна
   *[other] Где { -nope }
}
${messageId("{ $kind } shared")} = { $kind ->
    [female] Она
    [robot] Робот
   *[other] Он
}
${messageId("Uses { -brand }")} = <b>{ -brand }</b>
gone = Старое
`,
    );
    const problems = (await project.check()).filter((problem) => problem.where.includes("ru/app.ftl")).map((problem) => problem.message);
    expect(problems).toContain("records: the translation uses $extra, the code doesn't pass it");
    expect(problems.some((line) => line.includes("selects plural forms on $app, a string"))).toBe(true);
    expect(problems.some((line) => line.includes("[robot] isn't a value of $kind"))).toBe(true);
    expect(problems.some((line) => line.includes("unknown term -nope"))).toBe(true);
    expect(problems.some((line) => line.includes("<b> isn't an element the code gives"))).toBe(true);
    expect(problems).toContain("gone: obsolete (not in the source catalogue)");
    expect(problems.some((line) => line.includes("records: not stamped"))).toBe(true);
  });

  test("a translation dropping a variable is fine; stamp; stale after the source changes", async () => {
    writeFileSync(ru(), "# Переводчик: проверено.\nrecords = { $count ->\n    [one] одна запись\n   *[other] { $count } записей\n}\n");
    expect(project.stamp("ru")).toEqual(["src/locales/ru/app.ftl"]);
    const stamped = readFileSync(ru(), "utf8");
    expect(stamped).toContain("# Переводчик: проверено.\n# en: { $count } records\nrecords =");
    let problems = (await project.check()).filter((problem) => problem.message.startsWith("records:"));
    expect(problems.map((problem) => problem.message)).toEqual(["records: l10n-todo left (check plural/gender forms, then remove the line)"]);
    // The source refined: the translation is stale.
    writeFileSync(join(root, "src/locales/en/app.ftl"), source().replace("records = { $count } records", "records = { $count } records found"));
    problems = (await project.check()).filter((problem) => problem.message.startsWith("records:"));
    expect(problems.some((problem) => problem.level === "error" && problem.message.includes("the source changed since it was translated"))).toBe(true);
  });

  test("a refinement using a variable the code doesn't pass", async () => {
    writeFileSync(join(root, "src/locales/en/app.ftl"), source().replace(/records = .*/, "records = { $count } records by { $who }"));
    const problems = await project.check();
    expect(problems.some((problem) => problem.message === "records: the source uses $who, the code doesn't pass it")).toBe(true);
  });
});
