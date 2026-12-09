import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { t } from "./cli-l10n.js";
import { logCaught } from "./log.js";

/**
 * A Git merge driver for FTL catalogues (`l10n merge`, set up by `l10n
 * setup-git`). `@used` lists where the code uses a message, so any edit that
 * moves code changes it: two branches touching the same files conflict on
 * those lines alone. A conflict that is only `@used` takes the side with the
 * real change; the next `l10n extract` rewrites `@used` from the merged code.
 */

export class MergeError extends Error {
  override name = "MergeError";
}

/** What `l10n setup-git` suggests for `.gitattributes`: every FTL file (the driver leaves real conflicts alone). */
export const ATTRIBUTES_LINE = "*.ftl merge=l10n";

const usedLine = /^#\s*@used:/;
const withoutUsed = (lines: readonly string[]) => lines.filter((line) => !usedLine.test(line)).join("");

const escape = (char: string) => `\\${char}`;

/**
 * Resolves the conflicts of a diff3 merge (`git merge-file --diff3`) that differ in `@used` lines only: both sides
 * the same → ours; one side the same as the base → the other side. The rest stay, with the base section when
 * `keepBase` (the user's `merge.conflictStyle` is diff3 or zdiff3).
 */
export function resolveConflicts(merged: string, options: { markerSize?: number | undefined; keepBase?: boolean | undefined } = {}) {
  const size = options.markerSize ?? 7;
  const marker = (char: string, label: boolean) => new RegExp(`^${escape(char)}{${size}}${label ? "(?: .*)?" : ""}\\r?\\n?$`);
  const [open, baseMark, split, close] = [marker("<", true), marker("|", true), marker("=", false), marker(">", true)];
  const lines = merged.split(/(?<=\n)/);
  const out: string[] = [];
  let conflicts = 0;
  let resolved = 0;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (!open.test(line)) {
      out.push(line);
      continue;
    }
    const parts = { ours: [] as string[], base: [] as string[], theirs: [] as string[] };
    let part: keyof typeof parts = "ours";
    let base: string | undefined;
    let middle: string | undefined;
    let end: string | undefined;
    let next = index + 1;
    for (; next < lines.length; next++) {
      const current = lines[next]!;
      if (part === "ours" && baseMark.test(current)) {
        base = current;
        part = "base";
      } else if (part !== "theirs" && split.test(current)) {
        middle = current;
        part = "theirs";
      } else if (part === "theirs" && close.test(current)) {
        end = current;
        break;
      } else parts[part].push(current);
    }
    // Not a whole conflict: left as it is.
    if (end === undefined || middle === undefined) {
      out.push(...lines.slice(index));
      break;
    }
    index = next;
    const ours = withoutUsed(parts.ours);
    const theirs = withoutUsed(parts.theirs);
    const pick =
      ours === theirs
        ? parts.ours
        : base === undefined
          ? undefined
          : ours === withoutUsed(parts.base)
            ? parts.theirs
            : theirs === withoutUsed(parts.base)
              ? parts.ours
              : undefined;
    if (pick) {
      resolved++;
      out.push(...pick);
      continue;
    }
    conflicts++;
    out.push(line, ...parts.ours, ...(options.keepBase && base !== undefined ? [base, ...parts.base] : []), middle, ...parts.theirs, end);
  }
  return { text: out.join(""), conflicts, resolved };
}

function git(args: string[], cwd?: string) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  if (result.error)
    throw new MergeError(t({ id: "merge-git-missing", msg: "cannot run git: { $error }" }, { error: result.error.message }), { cause: result.error });
  return { status: result.status ?? 255, stdout: result.stdout, stderr: result.stderr.trim() };
}

/** The user's `merge.conflictStyle`: diff3 and zdiff3 show the base. */
function keepsBase(): boolean {
  const style = git(["config", "--get", "merge.conflictStyle"]);
  return style.status === 0 && /^z?diff3$/i.test(style.stdout.trim());
}

/**
 * `l10n merge %O %A %B %L %P`: merges `theirs` into `ours` (written in place) with `git merge-file`, then resolves
 * what differs only in `@used`. Returns 0 when nothing is left in conflict, 1 otherwise.
 */
export function mergeFiles(base: string, ours: string, theirs: string, markerSize = 7): number {
  const merged = git(["merge-file", "-p", "--diff3", `--marker-size=${markerSize}`, "-L", "ours", "-L", "base", "-L", "theirs", ours, base, theirs]);
  // Exit status: the number of conflicts (at most 127), above that an error.
  if (merged.status > 127) throw new MergeError(t({ id: "merge-failed", msg: "git merge-file failed: { $error }" }, { error: merged.stderr }));
  if (merged.status === 0) {
    writeFileSync(ours, merged.stdout);
    return 0;
  }
  const { text, conflicts } = resolveConflicts(merged.stdout, { markerSize, keepBase: keepsBase() });
  writeFileSync(ours, text);
  return conflicts ? 1 : 0;
}

const shellWord = (word: string) => (/^[\w./@%+=:,-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`);

export type SetupResult =
  | { repository: false; reason: string }
  | {
      repository: true;
      driver: string;
      /** A `.gitattributes` (or `info/attributes`) line already uses `merge=l10n`. */
      attributes: boolean;
    };

/**
 * `l10n setup-git`: the repository's local config runs `l10n merge` for `merge=l10n`. Git runs a merge driver from
 * the top of the work tree, so the default command is this folder's `node_modules/.bin/l10n` relative to it (the
 * same in every work tree).
 */
export function setupGit(cwd: string, command?: string): SetupResult {
  let top: string;
  try {
    const found = git(["rev-parse", "--show-toplevel"], cwd);
    if (found.status !== 0 || !found.stdout.trim()) return { repository: false, reason: found.stderr };
    top = found.stdout.trim();
  } catch (error) {
    logCaught("fluent-kit/setup-git", error, "debug");
    return { repository: false, reason: error instanceof Error ? error.message : String(error) };
  }
  const bin = relative(realpathSync(top), join(realpathSync(cwd), "node_modules/.bin/l10n")).replaceAll("\\", "/");
  const driver = `${command ?? shellWord(bin)} merge %O %A %B %L %P`;
  for (const [key, value] of [
    ["merge.l10n.name", "FTL catalogues: conflicts in @used lines resolved (@jag-k/fluent-kit)"],
    ["merge.l10n.driver", driver],
  ] as const) {
    const set = git(["config", "--local", key, value], top);
    if (set.status !== 0) throw new MergeError(t({ id: "setup-git-config-failed", msg: "git config { $key } failed: { $error }" }, { key, error: set.stderr }));
  }
  const files = git(["ls-files", "-co", "--exclude-standard", "-z", "--", ":(glob)**/.gitattributes"], top)
    .stdout.split("\0")
    .filter(Boolean)
    .map((path) => resolve(top, path));
  const info = git(["rev-parse", "--git-path", "info/attributes"], top).stdout.trim();
  if (info) files.push(resolve(top, info));
  const attributes = files.some((path) => {
    try {
      return /(^|\s)merge=l10n(\s|$)/m.test(readFileSync(path, "utf8"));
    } catch (error) {
      logCaught(`fluent-kit/setup-git ${path}`, error, "debug");
      return false;
    }
  });
  return { repository: true, driver, attributes };
}
