import { describe, expect, test } from "vitest";
import { messageId } from "@jag-k/fluent";
import { scanFile } from "../src/scan";

const modules = { "@ui/lib/l10n": { t: ["t"], msg: ["msg"], Localized: ["Localized"] } };
const scan = (code: string) => scanFile("/repo/src/a.tsx", code, "/repo", modules);
const head = 'import { Localized, msg, t } from "@ui/lib/l10n";\n';

describe("extractor", () => {
  test("t with a literal, a descriptor; msg; Localized; places", () => {
    const { found, problems } = scan(`${head}function A() {
  t("Import from other apps");
  t({ id: "import-where", msg: "Where the { $app } data is", context: "dialog", comment: "The app's name" }, { app });
  const label = msg("Bot commands");
  return <Localized text="Nothing found. <link>Open</link>" elems={{ link: <a /> }} />;
}`);
    expect(problems).toEqual([]);
    expect(found.map((item) => [item.id, item.text, item.kind, item.place.line])).toEqual([
      [messageId("Import from other apps"), "Import from other apps", "t", 3],
      ["import-where", "Where the { $app } data is", "t", 4],
      [messageId("Bot commands"), "Bot commands", "msg", 5],
      [messageId("Nothing found. <link>Open</link>"), "Nothing found. <link>Open</link>", "Localized", 6],
    ]);
    expect(found[1]?.notes).toEqual(["The app's name"]);
    expect(found[1]?.passed?.map((arg) => arg.name)).toEqual(["app"]);
    expect(found[0]?.passed).toEqual([]);
    expect(found[2]?.passed).toBeUndefined();
  });

  test("attributes of a descriptor become the message's attribute lines; a non-literal one is an error", () => {
    const { found, problems } = scan(`${head}function A() {
  t({ id: "font", msg: "Font", attributes: { hint: "Installed where OBS runs", "aria-label": "Font" } });
  t({ id: "bad", msg: "Bad", attributes: { hint: someText } });
}`);
    expect(found.map((item) => [item.id, item.text])).toEqual([["font", "Font\n.hint = Installed where OBS runs\n.aria-label = Font"]]);
    expect(problems.map((problem) => problem.message)).toEqual(["id, context, comment and attributes must be literals (no ids built at run time)"]);
  });

  test("every branch of a conditional is a text of its own (a message variable extracts nothing)", () => {
    const { found, problems } = scan(`${head}function A() {
  t(on ? { id: "fav-remove", msg: "Remove { $name }" } : { id: "fav-add", msg: "Add { $name }" }, { name });
  t(a ? "Yes" : b ? (saved as Message) : "No");
}`);
    expect(problems).toEqual([]);
    expect(found.map((item) => [item.id, item.passed?.map((arg) => arg.name)])).toEqual([
      ["fav-remove", ["name"]],
      ["fav-add", ["name"]],
      [messageId("Yes"), []],
      [messageId("No"), []],
    ]);
  });

  test("context changes the generated id", () => {
    const { found } = scan(`${head}function A() { t({ msg: "Check", context: "verb" }); }`);
    expect(found[0]?.id).toBe(messageId("Check", "verb"));
    expect(found[0]?.explicit).toBe(false);
  });

  test("comments above (several lines), on the same line, in JSX", () => {
    const { found } = scan(`${head}function A() {
  // l10n: First line.
  // l10n: Second line.
  t("One");
  return (
    <div>
      {/* l10n: A JSX note. */}
      <Localized text="Two" />
    </div>
  );
}`);
    expect(found[0]?.notes).toEqual(["First line.", "Second line."]);
    expect(found[1]?.notes).toEqual(["A JSX note."]);
  });

  test("t.byId is skipped; a non-literal text with an id is treated as byId", () => {
    const { found, problems } = scan(`${head}function A(text: string) { t.byId("import-records", { count }); t({ id: "x", msg: text }); }`);
    expect(found).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("dynamic ids are errors", () => {
    const { problems } = scan(`${head}function A(text: string, id: string) {
  t(\`a \${text}\`);
  t({ msg: text });
  t({ id, msg: "x" });
  msg(text);
  t("a" + text);
}`);
    expect(problems.map((problem) => [problem.level, problem.where])).toEqual([
      ["error", "src/a.tsx:3"],
      ["error", "src/a.tsx:4"],
      ["error", "src/a.tsx:5"],
      ["error", "src/a.tsx:6"],
      ["error", "src/a.tsx:7"],
    ]);
  });

  test("a message defined ahead passed to t: nothing to extract, no problem", () => {
    const { found, problems } = scan(`${head}const label = msg("Counters");\nfunction A() { return t(label); }`);
    expect(found.map((item) => item.text)).toEqual(["Counters"]);
    expect(problems).toEqual([]);
  });

  test("aliases and passing t around are reported (the extractor can't see those calls)", () => {
    const { problems } = scan(`${head}const tr = t;\nfunction A() { [1].map(t); }`);
    expect(problems.map((problem) => problem.where)).toEqual(["src/a.tsx:2", "src/a.tsx:3"]);
    expect(problems[0]?.message).toContain("not called directly");
  });

  test("t at module level is reported", () => {
    const { problems } = scan(`${head}const title = t("Title");`);
    expect(problems[0]?.message).toContain("module level");
  });

  test("names come from the config: another module, a renamed import", () => {
    const { found } = scanFile("/repo/src/b.ts", 'import { streamT as s } from "@shared/l10n-stream";\nfunction A() { s("Not found"); }', "/repo", {
      "@shared/l10n-stream": { t: ["streamT"] },
    });
    expect(found.map((item) => item.text)).toEqual(["Not found"]);
    expect(scanFile("/repo/src/c.ts", 'import { t } from "elsewhere";\nt("x");', "/repo", modules).found).toEqual([]);
  });

  test("offsets are UTF-16 (spans for the TS API)", () => {
    const code = `${head}const a = "«»…";\nfunction A() { t("{ $n } items", { n: a.length }); }`;
    const { found } = scan(code);
    const arg = found[0]?.passed?.[0];
    expect(code.slice(arg?.start, arg?.end)).toBe("a.length");
  });
});

test("hardcoded text in the markup: JSX text and text attributes, not code/pre, not expressions", () => {
  const { hardcoded } = scan(`${head}function A() {
  return (
    <div title="Open settings" class="x" aria-label={t("Close")}>
      Hello there
      <code>npm i x</code>
      {" "}
      <input placeholder="!song" />
      <span>42 — 7</span>
      {t("Fine")}
    </div>
  );
}`);
  expect(hardcoded.map((item) => item.text)).toEqual(["Open settings", "Hello there", "!song"]);
});

describe("types from the expression's shape (no TypeScript)", () => {
  test("wrappers, literals, dates, lengths, number and string calls, arithmetic, a choice of strings, as", () => {
    const { found } = scan(`import { t } from "@ui/lib/l10n";
import { date as when, list, number } from "@jag-k/fluent";
declare const items: string[]; declare const set: Set<number>; declare const x: unknown; declare const ok: boolean; declare const n: number;
export const a = () => t("{ $a }{ $b }{ $c }{ $d }{ $e }{ $f }{ $g }{ $h }{ $i }{ $j }{ $k }{ $l }{ $m }{ $o }{ $p }{ $q }{ $r }{ $s }", {
  a: number(x), b: when(x), c: list(items),
  d: 3, e: "text", f: \`\${n} items\`, g: new Date(),
  h: items.length, i: set.size, j: Number(x), k: Math.round(n), l: Date.now(), m: -1,
  o: n.toFixed(2), p: items.join(", "), q: n * 2, r: ok ? "on" : "off", s: x as number,
});
export const unknown = () => t("{ $u }{ $v }{ $w }", { u: x, v: items, w: n + x });
`);
    const guesses = Object.fromEntries(found.flatMap((item) => item.passed ?? []).map((arg) => [arg.name, arg.guess]));
    expect(guesses).toEqual({
      a: { kind: "number" },
      b: { kind: "date" },
      c: { kind: "list" },
      d: { kind: "number" },
      e: { kind: "string" },
      f: { kind: "string" },
      g: { kind: "date" },
      h: { kind: "number" },
      i: { kind: "number" },
      j: { kind: "number" },
      k: { kind: "number" },
      l: { kind: "number" },
      m: { kind: "number" },
      o: { kind: "string" },
      p: { kind: "string" },
      q: { kind: "number" },
      r: { kind: "string", values: ["off", "on"] },
      s: { kind: "number" },
      u: undefined,
      v: undefined,
      w: undefined,
    });
  });

  test("wrappers only count when imported from @jag-k/fluent or a configured module", () => {
    const { found } = scan(`import { t } from "@ui/lib/l10n";
const number = (x: unknown) => x;
export const a = () => t("{ $a }", { a: number(1) });
`);
    expect(found[0]?.passed?.[0]?.guess).toBeUndefined();
  });
});
