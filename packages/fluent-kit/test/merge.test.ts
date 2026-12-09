import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { resolveConflicts } from "../src/merge";
import { write } from "./write";

/**
 * The Git merge driver (`l10n merge`) and its setup (`l10n setup-git`), run
 * from the sources as Git runs them: a process, in a temporary repository.
 */
const cli = join(import.meta.dirname, "../src/cli.ts");
const hooks = join(import.meta.dirname, "source-hooks.ts");
const node = ["--no-warnings", "--experimental-transform-types", "--conditions=@jag-k/source", "--import", hooks, cli];
const quote = (word: string) => `'${word.replaceAll("'", "'\\''")}'`;
const command = [process.execPath, ...node].map(quote).join(" ");

let temp = "";
beforeAll(() => {
  temp = realpathSync(mkdtempSync(join(tmpdir(), "l10n-merge-")));
});
afterAll(() => rmSync(temp, { recursive: true, force: true }));

const env = (cwd: string) => ({ ...process.env, LC_ALL: "C", GIT_CEILING_DIRECTORIES: temp, GIT_CONFIG_NOSYSTEM: "1", HOME: cwd });

function run(file: string, args: string[], cwd: string) {
  const result = spawnSync(file, args, { cwd, env: env(cwd), encoding: "utf8" });
  if (result.error) throw result.error;
  return { code: result.status ?? 1, output: `${result.stdout}${result.stderr}` };
}
const l10n = (cwd: string, ...args: string[]) => run(process.execPath, [...node, ...args], cwd);
function git(cwd: string, ...args: string[]) {
  const result = run("git", args, cwd);
  if (result.code !== 0) throw new Error(`git ${args.join(" ")}: ${result.output}`);
  return result.output;
}

/** A repository with `.gitattributes` and the driver set up by `l10n setup-git`, the catalogue committed on `main`. */
async function repository(name: string, catalogue: string): Promise<string> {
  const dir = join(temp, name);
  await write(join(dir, ".gitattributes"), "locales/**/*.ftl merge=l10n\n");
  await write(join(dir, "locales/en/app.ftl"), catalogue);
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "user.email", "test@example.com");
  const setup = l10n(dir, "setup-git", `--command=${command}`);
  expect(setup.code, setup.output).toBe(0);
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "base");
  return dir;
}

/** `edit` on a branch `other`, `mine` on `main`, then `other` merged into `main` (from a subfolder: Git runs the driver at the top). */
function merge(dir: string, mine: (text: string) => string, theirs: (text: string) => string) {
  const path = join(dir, "locales/en/app.ftl");
  git(dir, "checkout", "-q", "-b", "other");
  writeFileSync(path, theirs(readFileSync(path, "utf8")));
  git(dir, "commit", "-qam", "theirs");
  git(dir, "checkout", "-q", "main");
  writeFileSync(path, mine(readFileSync(path, "utf8")));
  git(dir, "commit", "-qam", "mine");
  const result = run("git", ["merge", "-q", "--no-edit", "other"], join(dir, "locales"));
  return { ...result, text: readFileSync(path, "utf8") };
}

const catalogue = (used: [number, number, number], texts: [string, string, string] = ["Hello", "Save", "Cancel"]) =>
  `# @used: src/app.tsx:${used[0]}
greeting = ${texts[0]}

# @used: src/app.tsx:${used[1]}, src/menu.tsx:4
save = ${texts[1]}

# @used: src/app.tsx:${used[2]}
cancel = ${texts[2]}
`;

describe("resolveConflicts", () => {
  const conflict = (ours: string, base: string, theirs: string) =>
    `before\n<<<<<<< ours\n${ours}||||||| base\n${base}=======\n${theirs}>>>>>>> theirs\nafter\n`;

  test("only @used differs: ours when the rest is the same, else the side that changed it", () => {
    expect(resolveConflicts(conflict("# @used: a:2\nx = 1\n", "# @used: a:1\nx = 1\n", "# @used: a:3\nx = 1\n"))).toEqual({
      text: "before\n# @used: a:2\nx = 1\nafter\n",
      conflicts: 0,
      resolved: 1,
    });
    expect(resolveConflicts(conflict("# @used: a:2\nx = 1\n", "# @used: a:1\nx = 1\n", "# @used: a:3\nx = 2\n")).text).toBe(
      "before\n# @used: a:3\nx = 2\nafter\n",
    );
    expect(resolveConflicts(conflict("# @used: a:2\nx = 3\n", "# @used: a:1\nx = 1\n", "# @used: a:3\nx = 1\n")).text).toBe(
      "before\n# @used: a:2\nx = 3\nafter\n",
    );
  });

  test("a real conflict stays; the base section only in diff3 style; the marker size as given", () => {
    const real = conflict("x = 2\n", "x = 1\n", "x = 3\n");
    expect(resolveConflicts(real)).toEqual({ text: "before\n<<<<<<< ours\nx = 2\n=======\nx = 3\n>>>>>>> theirs\nafter\n", conflicts: 1, resolved: 0 });
    expect(resolveConflicts(real, { keepBase: true }).text).toBe(real);
    const wide = real.replace(/^([<|=>])\1{6}/gm, (marker) => marker + marker[0]!.repeat(3));
    expect(resolveConflicts(wide, { markerSize: 10, keepBase: true })).toMatchObject({ text: wide, conflicts: 1 });
    expect(resolveConflicts(wide, { markerSize: 7 })).toMatchObject({ text: wide, conflicts: 0, resolved: 0 });
  });
});

describe("l10n merge as Git's merge driver", () => {
  test("branches that only moved code merge clean; a text changed on one side is kept", async () => {
    const dir = await repository("moved", catalogue([3, 5, 7]));
    const { code, output, text } = merge(
      dir,
      () => catalogue([4, 6, 8]),
      () => catalogue([2, 9, 12], ["Hello", "Save", "Close"]),
    );
    expect(code, output).toBe(0);
    expect(text).toBe(catalogue([4, 6, 8], ["Hello", "Save", "Close"]).replace("app.tsx:8", "app.tsx:12"));
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("a text changed on both sides stays a conflict (exit 1), in the user's conflict style", async () => {
    const dir = await repository("real", catalogue([3, 5, 7]));
    git(dir, "config", "merge.conflictStyle", "diff3");
    const { code, text } = merge(
      dir,
      () => catalogue([4, 6, 8], ["Hello", "Save", "Dismiss"]),
      () => catalogue([2, 9, 12], ["Hello", "Save", "Close"]),
    );
    expect(code).not.toBe(0);
    expect(text).toContain("<<<<<<< ours\n# @used: src/app.tsx:8\ncancel = Dismiss\n||||||| base\n# @used: src/app.tsx:7\ncancel = Cancel\n=======\n");
    expect(text).toContain("cancel = Close\n>>>>>>> theirs\n");
    expect(git(dir, "diff", "--name-only", "--diff-filter=U")).toBe("locales/en/app.ftl\n");
  });

  test("no config needed; usage errors exit 2", async () => {
    const dir = join(temp, "files");
    await write(join(dir, "base.ftl"), catalogue([1, 2, 3]));
    await write(join(dir, "ours.ftl"), catalogue([2, 3, 4]));
    await write(join(dir, "theirs.ftl"), catalogue([5, 6, 7]));
    expect(l10n(dir, "merge", "base.ftl", "ours.ftl", "theirs.ftl", "7", "app.ftl").code).toBe(0);
    expect(readFileSync(join(dir, "ours.ftl"), "utf8")).toBe(catalogue([2, 3, 4]));
    expect(l10n(dir, "merge", "base.ftl", "ours.ftl")).toMatchObject({ code: 2 });
    expect(l10n(dir, "merge", "base.ftl", "ours.ftl", "theirs.ftl", "0").output).toContain("the marker size must be a positive whole number");
  });
});

describe("l10n setup-git", () => {
  test("sets the driver: the project's own l10n relative to the top of the work tree; hints at .gitattributes", async () => {
    const dir = join(temp, "setup");
    await write(join(dir, "app/package.json"), "{}");
    git(dir, "init", "-q");
    const first = l10n(join(dir, "app"), "setup-git");
    expect(first.code, first.output).toBe(0);
    expect(git(dir, "config", "--get", "merge.l10n.driver")).toBe("app/node_modules/.bin/l10n merge %O %A %B %L %P\n");
    expect(first.output).toContain("*.ftl merge=l10n");
    await write(join(dir, "app/.gitattributes"), "locales/**/*.ftl merge=l10n\n");
    const again = l10n(dir, "setup-git", "--command=npx l10n");
    expect(git(dir, "config", "--get", "merge.l10n.driver")).toBe("npx l10n merge %O %A %B %L %P\n");
    expect(again.output).not.toContain(".gitattributes");
  });

  test("outside a repository: a note, exit 0 (safe in prepare)", async () => {
    const dir = join(temp, "plain");
    await write(join(dir, "package.json"), "{}");
    expect(l10n(dir, "setup-git")).toEqual({ code: 0, output: "[l10n] not in a Git repository: merge driver not set up\n" });
  });
});
