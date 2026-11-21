import { expect, test } from "vitest";
import { checkUses, idsOfType } from "../src/uses";

test("a printed id type: literal ids, and what isn't literal", () => {
  expect(idsOfType('"a-ok" | "a-error"')).toEqual({ ids: ["a-ok", "a-error"], loose: [] });
  expect(idsOfType('`a-${string}` | "b"')).toEqual({ ids: ["b"], loose: ["`a-${string}`"] });
  expect(idsOfType("string")).toEqual({ ids: [], loose: ["string"] });
});

test("the source against the uses: missing ids, ids that aren't literal, messages nothing uses", () => {
  const files = [{ path: "ru/a.ftl", text: "a-ok = Ок\na-old = Старое\nb = { a-ref }\na-ref = Ссылка\na-mapped = В карте\n" }];
  const uses = [
    { place: { file: "x.ts", line: 1 }, ids: ["b", "a-ok"], loose: [], asked: true },
    { place: { file: "x.ts", line: 2 }, ids: ["c"], loose: ["`a-${string}`"], asked: true },
    // Built elsewhere, not asked: counts as used, never reported.
    { place: { file: "y.ts", line: 3 }, ids: ["zzz"], loose: ["`z-${number}`"], asked: false },
  ];
  const problems = checkUses([{ name: "ids", files: files.map((file) => ({ ...file, byHand: true })) }], uses, new Set(["a-mapped"]), {
    source: "error",
    unused: "warn",
  });
  expect(problems.map((problem) => `${problem.level} ${problem.where} ${problem.message}`)).toEqual([
    "error x.ts:2 c: the code asks for it, no source catalogue has it",
    "error x.ts:2 `a-${string}`: not a literal id: narrow the part to a union of literals, or pass the value to the message as a variable",
    "warn ru/a.ftl:2 a-old: unused (no code names it)",
  ]);
});
