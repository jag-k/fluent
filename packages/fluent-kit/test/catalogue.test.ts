import { describe, expect, test } from "vitest";
import { messageId } from "@jag-k/fluent";
import { codeHash, type Extracted, updateSource } from "../src/catalogue";
import type { Problem } from "../src/scan";
import type { VarType } from "../src/types";

const item = (id: string, text: string, line = 1, vars: Record<string, VarType> = {}, notes: string[] = []): Extracted => ({
  id,
  explicit: !id.startsWith("m-"),
  text,
  notes,
  places: [{ file: "src/a.tsx", line }],
  vars: new Map(Object.entries(vars)),
});
const run = (existing: string, items: Extracted[]) => {
  const problems: Problem[] = [];
  const text = updateSource(existing, new Map(items.map((entry) => [entry.id, entry])), "en/ui.ftl", problems);
  return { text, problems };
};

describe("source catalogue", () => {
  test("new: the code's text verbatim, tool lines, l10n-todo when it has variables", () => {
    const { text } = run("", [
      item("import-title", "Import from other apps", 3, {}, ["The dialog's title."]),
      item("import-where", "Where the { $app } data is", 5, { app: { kind: "string" } }),
    ]);
    expect(text).toBe(`## src/a.tsx

# @note: The dialog's title.
# @used: src/a.tsx:3
# @code: ${codeHash("Import from other apps")}
import-title = Import from other apps

# l10n-todo
# @vars: $app (string)
# @used: src/a.tsx:5
# @code: ${codeHash("Where the { $app } data is")}
import-where = Where the { $app } data is
`);
  });

  test('used: "file": each file once, in the order of use; a generated place as it is', () => {
    const places = [
      { file: "src/b.tsx", line: 9 },
      { file: "src/a.tsx", line: 2 },
      { file: "src/b.tsx", line: 1 },
      { file: "manifest.json", line: 0, at: "settings.title" },
    ];
    const messages = new Map([["title", { ...item("title", "Title"), places }]]);
    const text = (used?: "line" | "file") => updateSource("", messages, "en/ui.ftl", [], { used });
    expect(text("file")).toContain("# @used: src/b.tsx, src/a.tsx, manifest.json#settings.title\n");
    expect(text()).toContain("# @used: src/b.tsx:9, src/a.tsx:2, src/b.tsx:1, manifest.json#settings.title\n");
    // Grouped by the first file all the same.
    expect(text("file")).toMatch(/^## src\/b\.tsx\n/);
  });

  test('used: "none": no @used; a new message still joins its file\'s group', () => {
    const problems: Problem[] = [];
    const update = (existing: string, items: Extracted[]) =>
      updateSource(existing, new Map(items.map((entry) => [entry.id, entry])), "en/ui.ftl", problems, { used: "none" });
    const other = { ...item("other", "Other"), places: [{ file: "src/b.tsx", line: 1 }] };
    const first = update("", [item("one", "One", 1), other]);
    expect(first).not.toContain("@used");
    const second = update(first, [item("one", "One", 1), other, item("two", "Two", 5)]);
    expect(second).toBe(`## src/a.tsx

# @code: ${codeHash("One")}
one = One

# @code: ${codeHash("Two")}
two = Two

## src/b.tsx

# @code: ${codeHash("Other")}
other = Other
`);
    expect(problems).toEqual([]);
  });

  test("the context goes to the translator (@context)", () => {
    const { text } = run("", [{ ...item(messageId("Check", "a verb"), "Check"), context: "a verb" }]);
    expect(text).toContain("# @context: a verb\n");
  });

  test("unchanged code text: a refinement is kept, human comments kept, @ lines rewritten", () => {
    const code = "{ $count } records";
    const existing = `# A human note about tone.
# @used: src/old.tsx:1
# @code: ${codeHash(code)}
import-records =
    { $count ->
        [one] { $count } record
       *[other] { $count } records
    }
`;
    const { text } = run(existing, [item("import-records", code, 9, { count: { kind: "number" } })]);
    expect(text).toContain("# A human note about tone.\n# @vars: $count (number)\n# @used: src/a.tsx:9\n");
    expect(text).toContain("[one] { $count } record");
    expect(text).not.toContain("l10n-todo");
  });

  test("code text changed (explicit id): reset to the new text, l10n-todo added", () => {
    const existing = `# @code: ${codeHash("Old text")}\nimport-title =\n    { $x ->\n       *[other] refined\n    }\n`;
    const { text } = run(existing, [item("import-title", "New text")]);
    expect(text).toContain("# l10n-todo\n");
    expect(text).toContain("import-title = New text");
    expect(text).not.toContain("refined");
  });

  test("gone from the code: dropped; written by hand into the generated file: dropped with a warning", () => {
    const existing = `# @code: ${codeHash("Gone")}\nimport-gone = Gone\n# By hand, named by data.\nimport-help = Steps\n`;
    const { text, problems } = run(existing, []);
    expect(text).not.toContain("import-gone");
    expect(text).not.toContain("import-help");
    expect(problems.map((problem) => problem.message)).toEqual([
      "import-help: no source gives it, dropped (a generated file belongs to its sources: write it in another file)",
    ]);
  });

  test("generated id changed: the old one dropped, the new one added", () => {
    const before = messageId("Import");
    const existing = `# @code: ${codeHash("Import")}\n${before} = Import\n`;
    const after = messageId("Import data");
    const { text } = run(existing, [item(after, "Import data")]);
    expect(text).not.toContain(before);
    expect(text).toContain(`${after} = Import data`);
  });

  test("a hand-written message the code now names: adopted, l10n-todo", () => {
    const { text } = run("import-run = Run it\n", [item("import-run", "Import")]);
    expect(text).toContain("import-run = Run it");
    expect(text).toContain("# l10n-todo");
  });

  test("new messages go after the last of their file; another file gets a group", () => {
    const existing = `## src/a.tsx\n\n# @used: src/a.tsx:1\n# @code: ${codeHash("One")}\none = One\n\n## src/z.tsx\n\n# @used: src/z.tsx:1\n# @code: ${codeHash("Zed")}\nzed = Zed\n`;
    const two = item("two", "Two", 2);
    const other = { ...item("other", "Other"), places: [{ file: "src/b.tsx", line: 1 }] };
    const { text } = run(
      existing,
      [item("one", "One"), item("zed", "Zed"), two, other].map((entry) =>
        entry.id === "zed" ? { ...entry, places: [{ file: "src/z.tsx", line: 1 }] } : entry,
      ),
    );
    expect(text.indexOf("two = Two")).toBeGreaterThan(text.indexOf("one = One"));
    expect(text.indexOf("two = Two")).toBeLessThan(text.indexOf("## src/z.tsx"));
    expect(text).toContain("## src/b.tsx\n\n# @used: src/b.tsx:1");
  });

  test("multi-line text and attributes", () => {
    const { text } = run("", [item("check", "Check\n.title = Find data"), item("help", "Line one.\n    Line two.")]);
    expect(text).toContain("check = Check\n    .title = Find data");
    expect(text).toContain("help =\n    Line one.\n    Line two.");
  });

  test("invalid FTL in the code is reported with its place", () => {
    const { problems } = run("", [item("bad", "{ $unclosed", 7)]);
    expect(problems[0]?.where).toBe("src/a.tsx:7");
  });

  test("idempotent", () => {
    const items = [item("a", "A { $n }", 1, { n: { kind: "number" } }), item("b", "B\n.title = T", 2)];
    const once = run("", items).text;
    expect(run(once, items).text).toBe(once);
  });
});
