/**
 * The agent skills the packages ship (`skills/<name>/SKILL.md`, linked by pnpm
 * into a project's agent folders): valid as the Agent Skills spec has them
 * (https://agentskills.io/specification), names unique across the packages.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";

const packages = resolve(import.meta.dirname, "../packages");
const skills = readdirSync(packages).flatMap((pkg) => {
  const dir = join(packages, pkg, "skills");
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return names.map((name) => ({ pkg, name, text: readFileSync(join(dir, name, "SKILL.md"), "utf8") }));
});

test("every package ships a skill", () => {
  expect(new Set(skills.map((skill) => skill.pkg))).toEqual(new Set(readdirSync(packages)));
});

test.each(skills)("$pkg/$name: frontmatter as the spec requires", ({ name, text }) => {
  const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
  const field = (key: string) => new RegExp(`^${key}: (.+)$`, "m").exec(frontmatter)?.[1];
  expect(field("name")).toBe(name);
  expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  expect(name.length).toBeLessThanOrEqual(64);
  const description = field("description") ?? "";
  expect(description.length).toBeGreaterThan(0);
  expect(description.length).toBeLessThanOrEqual(1024);
  expect(text.split("\n").length).toBeLessThan(500);
});

test("skill names are unique across the packages", () => {
  expect(new Set(skills.map((skill) => skill.name)).size).toBe(skills.length);
});
