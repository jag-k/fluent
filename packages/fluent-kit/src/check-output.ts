import { t } from "./cli-l10n.js";
import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { entryId, ftl, parse } from "./ftl.js";
import type { Problem } from "./scan.js";

const fileOf = (problem: Problem): string => problem.where.replace(/:\d+(?::\d+)?$/, "");

function kindLabel(kind: string): string {
  switch (kind) {
    case "l10n-todo left":
      return t({ id: "kind-todo", msg: "l10n-todo left" });
    case "not stamped":
      return t({ id: "kind-not-stamped", msg: "not stamped" });
    case "unused":
      return t({ id: "kind-unused", msg: "unused" });
    case "obsolete":
      return t({ id: "kind-obsolete", msg: "obsolete" });
    case "stale":
      return t({ id: "kind-stale", msg: "stale" });
    case "missing value":
      return t({ id: "kind-missing-value", msg: "missing value" });
    case "extra value":
      return t({ id: "kind-extra-value", msg: "extra value" });
    case "missing attribute":
      return t({ id: "kind-missing-attribute", msg: "missing attribute" });
    case "extra attribute":
      return t({ id: "kind-extra-attribute", msg: "extra attribute" });
    case "missing catalogue":
      return t({ id: "kind-missing-catalogue", msg: "missing catalogue" });
    case "missing message":
      return t({ id: "kind-missing-message", msg: "missing message" });
    case "extra element":
      return t({ id: "kind-extra-element", msg: "extra element" });
    case "missing element":
      return t({ id: "kind-missing-element", msg: "missing element" });
    case "unreachable plural variant":
      return t({ id: "kind-unreachable-plural-variant", msg: "unreachable plural variant" });
    case "unknown source id":
      return t({ id: "kind-unknown-source-id", msg: "unknown source id" });
    case "nonliteral id":
      return t({ id: "kind-nonliteral-id", msg: "nonliteral id" });
    case "hardcoded text":
      return t({ id: "kind-hardcoded-text", msg: "hardcoded text" });
    case "t() at module level":
      return t({ id: "kind-module-level", msg: "t() at module level" });
    case "conflicting variable types":
      return t({ id: "kind-conflicting-variable-types", msg: "conflicting variable types" });
    case "translator used indirectly":
      return t({ id: "kind-translator-used-indirectly", msg: "translator used indirectly" });
    case "message in generated file":
      return t({ id: "kind-message-in-generated-file", msg: "message in generated file" });
    case "other":
      return t({ id: "kind-other", msg: "other" });
    default:
      return kind;
  }
}

export function reportProblems(problems: Problem[], mode: "verbose" | "summary" | ((problem: Problem) => boolean) = "verbose"): boolean {
  const hidden = new Map<string, { count: number; files: Map<string, number> }>();
  let warnings = 0;
  let failed = false;
  for (const problem of problems) {
    if (problem.level === "error") {
      console.error(t({ id: "cli-output-error", msg: "error: { $where }: { $message }" }, { where: problem.where, message: problem.message }));
      failed = true;
    } else if (mode === "verbose" || (typeof mode === "function" && mode(problem))) {
      console.warn(t({ id: "cli-output-warning", msg: "warn: { $where }: { $message }" }, { where: problem.where, message: problem.message }));
    } else {
      const kind = problem.kind ?? "other";
      const group = hidden.get(kind) ?? { count: 0, files: new Map<string, number>() };
      const file = fileOf(problem);
      group.count++;
      group.files.set(file, (group.files.get(file) ?? 0) + 1);
      hidden.set(kind, group);
      warnings++;
    }
  }
  const groups = [...hidden].toSorted(([a], [b]) => a.localeCompare(b));
  if (mode === "summary" && warnings) {
    console.warn(t({ id: "cli-summary", msg: "[l10n] { $count } warning(s):" }, { count: warnings }));
    for (const [kind, { count, files }] of groups) {
      const counts = [...files].toSorted(([a], [b]) => a.localeCompare(b)).map(([file, total]) => `${file}: ${total}`);
      console.warn(`  ${kindLabel(kind)}: ${count} (${counts.join(", ")})`);
    }
  } else if (warnings) {
    console.warn(
      t(
        { id: "cli-summary-other", msg: "[l10n] { $count } other warning(s): { $groups }" },
        { count: warnings, groups: groups.map(([kind, { count }]) => `${kindLabel(kind)}: ${count}`).join(", ") },
      ),
    );
  }
  return failed;
}

export class GitError extends Error {
  override name = "GitError";
}

function messages(text: string) {
  const entries = new Map<string, ftl.Message | ftl.Term>();
  for (const entry of parse(text).body) {
    if (!(entry instanceof ftl.Message || entry instanceof ftl.Term)) continue;
    const id = entryId(entry);
    if (!entries.has(id)) entries.set(id, entry);
  }
  return entries;
}

/** The index against HEAD, or the working tree against an explicit commit. */
export function changedWarnings(root: string, ref?: string): (problem: Problem) => boolean {
  const git = (...args: string[]): string => {
    try {
      return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    } catch (error) {
      const detail = (error as { stderr?: string }).stderr?.trim() || (error instanceof Error ? error.message : String(error));
      throw new GitError(`--changed: ${detail}`, { cause: error });
    }
  };
  const top = realpathSync(git("rev-parse", "--show-toplevel").replace(/\r?\n$/, ""));
  const directory = realpathSync(root);
  const base = ref === undefined ? "HEAD" : git("rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`).trimEnd();
  const names = git(
    "diff",
    "--name-status",
    "-z",
    "--no-ext-diff",
    "--no-renames",
    "--no-relative",
    ...(ref === undefined ? ["--cached"] : [base]),
    "--",
  ).split("\0");
  const files = new Map<string, string>();
  for (let index = 0; index + 1 < names.length; index += 2) files.set(names[index + 1]!, names[index]!);
  if (ref !== undefined)
    for (const path of git("ls-files", "--full-name", "--others", "--exclude-standard", "-z", "--", ":/").split("\0"))
      if (path && !files.has(path)) files.set(path, "A");

  const changed = new Map<string, Set<string>>();
  return (problem) => {
    const path = relative(top, resolve(directory, problem.entry?.path ?? fileOf(problem)))
      .split(sep)
      .join("/");
    if (!path || path === ".." || path.startsWith("../") || isAbsolute(path)) return false;
    const status = files.get(path);
    if (!status || status === "U") return false;
    if (!problem.entry) return true;
    let ids = changed.get(path);
    if (!ids) {
      const before = messages(status === "A" ? "" : git("show", `${base}:${path}`));
      const current = ref === undefined ? (status === "D" ? "" : git("show", `:0:${path}`)) : readFileSync(resolve(top, path), "utf8");
      ids = new Set<string>();
      for (const [id, entry] of messages(current)) {
        const original = before.get(id);
        if (!original || !entry.equals(original)) ids.add(id);
      }
      changed.set(path, ids);
    }
    return ids.has(problem.entry.id);
  };
}
