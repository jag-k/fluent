import { expect, test } from "vitest";
import { brokenEntries, termNames, withoutEntries } from "../src/entries";

test("brokenEntries counts what the run-time parser skipped", () => {
  expect(brokenEntries("a = A\nb = { broken\nc = C\n")).toBe(1);
  expect(brokenEntries("a = A\n    .title = T\n-t = T\n")).toBe(0);
});

test("termNames: only terms", () => {
  expect(termNames("-a = A\nb = B\n-c =\n    { $x ->\n       *[x] C\n    }\n")).toEqual(new Set(["-a", "-c"]));
});

test("withoutEntries drops the entries with their comments, keeps group comments and the rest", () => {
  const text = "### Glossary\n\n# About a.\n-a = A\n\n# About b.\n-b =\n    { $case ->\n       *[x] B\n    }\n\n## Group\n-c = C\n";
  expect(withoutEntries(text, new Set(["-b"]))).toBe("### Glossary\n\n# About a.\n-a = A\n\n## Group\n-c = C\n");
  expect(withoutEntries(text, new Set())).toBe(text);
});
