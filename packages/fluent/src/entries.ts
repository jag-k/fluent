import { FluentResource } from "@fluent/bundle";

/** Lines that start an entry (`id =`, `-term =`). */
const ENTRY = /^(-?[a-zA-Z][\w-]*)[ \t]*=/;

/**
 * How many entries the run-time parser skipped: it drops a broken entry
 * silently, so entry starts are counted against what parsed (`l10n check`
 * says where and why).
 */
export function brokenEntries(text: string, parsed: FluentResource = new FluentResource(text)): number {
  const starts = text.split("\n").filter((line) => ENTRY.test(line)).length;
  return Math.max(0, starts - parsed.body.length);
}

/** The terms an FTL text defines (`-connections-section`). */
export function termNames(text: string): Set<string> {
  return new Set(
    text
      .split("\n")
      .map((line) => ENTRY.exec(line)?.[1])
      .filter((id): id is string => id?.startsWith("-") === true),
  );
}

/**
 * The text without the given entries (with their comments): a plugin's own
 * term of the same name as a glossary one wins in its bundle, and the bundle
 * reports no override.
 */
export function withoutEntries(text: string, ids: ReadonlySet<string>): string {
  if (!ids.size) return text;
  const out: string[] = [];
  let comments: string[] = [];
  let skipping = false;
  for (const line of text.split("\n")) {
    const id = ENTRY.exec(line)?.[1];
    if (id !== undefined) {
      skipping = ids.has(id);
      if (!skipping) out.push(...comments, line);
      comments = [];
    } else if (line.startsWith("#")) {
      // `#` comments belong to the next entry; `##`/`###` stand alone.
      if (line.startsWith("##")) out.push(...comments.splice(0), line);
      else comments.push(line);
      skipping = false;
    } else if (!skipping) out.push(...comments.splice(0), line);
  }
  return [...out, ...comments].join("\n");
}
