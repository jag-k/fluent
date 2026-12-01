import { t } from "./cli-l10n.js";
import type { Level } from "./config.js";
import type { CatalogueFile } from "./check.js";
import { entryId, ftl, lineAt, parse, referencesOf } from "./ftl.js";
import type { Place, Problem } from "./scan.js";

/**
 * The ids the code asks for (`t.byId`/`t.has`), resolved by their type: a
 * literal argument, the members of a template typed as a union of literals.
 * An id is concrete or it's an error: a part typed `string`/`number`
 * (`` `admin__x-${string}` ``) is a type that doesn't say which ids there
 * are (narrow it to a union of literals), or a value that belongs inside the
 * message as a variable, not in its id. No families, no index signatures.
 */
export interface ResolvedUse {
  place: Place;
  ids: string[];
  /** Parts of the type that aren't literal ids (`` `x-${string}` ``, `string`), as printed. */
  loose: string[];
  /** `t.byId`/`t.has` asks for it (checked against the source); else an id built elsewhere (only counts as used). */
  asked: boolean;
}

/** A printed id type → its literal ids and what isn't literal. */
export function idsOfType(printed: string): { ids: string[]; loose: string[] } {
  const ids: string[] = [];
  const loose: string[] = [];
  for (const part of printed.split(/\s*\|\s*/).filter(Boolean)) {
    if (/^"(?:[^"\\]|\\.)*"$/.test(part)) ids.push(JSON.parse(part) as string);
    else loose.push(part);
  }
  return { ids, loose };
}

/** A source catalogue as `checkUses` sees it. */
export interface SourceCatalogue {
  name: string;
  unused?: Level | undefined;
  /** Its files; `byHand`: written by hand (not generated), its messages only used by id. */
  files: Array<CatalogueFile & { byHand: boolean }>;
}

/** Message ids (and `id.attr`) of a set of files, with where each message is. */
function messagesOf(files: Array<CatalogueFile & { byHand: boolean }>) {
  const out = new Map<string, { path: string; where: string; keys: string[]; byHand: boolean }>();
  for (const file of files)
    for (const entry of parse(file.text).body) {
      if (!(entry instanceof ftl.Message) || out.has(entryId(entry))) continue;
      const id = entryId(entry);
      out.set(id, {
        path: file.path,
        where: `${file.path}:${lineAt(file.text, entry.span?.start ?? 0)}`,
        keys: [id, ...entry.attributes.map((attribute) => `${id}.${attribute.id.name}`)],
        byHand: file.byHand,
      });
    }
  return out;
}

/**
 * The source against the code: an id the code asks for that no source
 * catalogue has, or an id whose type isn't literal (`source`); a hand-written
 * message nothing uses (`unused`): no use names it, no string in the code is
 * its id (a map of ids), no message refers to it.
 */
export function checkUses(
  catalogues: readonly SourceCatalogue[],
  uses: readonly ResolvedUse[],
  strings: ReadonlySet<string>,
  levels: { source: Level; unused: Level },
): Problem[] {
  const problems: Problem[] = [];
  const push = (level: Level, where: string, message: string, kind: string, entry?: Problem["entry"]) => {
    if (level !== "off") problems.push({ level, where, message, kind, entry });
  };
  const messages = catalogues.map((catalogue) => ({ catalogue, messages: messagesOf(catalogue.files) }));
  const keys = new Set(messages.flatMap(({ messages: all }) => [...all.values()].flatMap((message) => message.keys)));

  const reported = new Set<string>();
  const once = (key: string) => !reported.has(key) && Boolean(reported.add(key));
  for (const use of uses) {
    if (!use.asked) continue;
    const where = `${use.place.file}:${use.place.line}`;
    for (const id of use.ids)
      if (!keys.has(id) && once(`${where} ${id}`))
        push(
          levels.source,
          where,
          t({ id: "check-unknown-id", msg: "{ $id }: the code asks for it, no source catalogue has it" }, { id }),
          "unknown source id",
        );
    for (const part of use.loose)
      if (once(`${where} ${part}`))
        push(
          levels.source,
          where,
          t(
            {
              id: "check-nonliteral-id",
              msg: "{ $part }: not a literal id: narrow the part to a union of literals, or pass the value to the message as a variable",
            },
            { part },
          ),
          "nonliteral id",
        );
  }

  const named = new Set([...strings, ...uses.flatMap((use) => use.ids)]);
  const referred = new Set<string>();
  for (const catalogue of catalogues)
    for (const file of catalogue.files)
      for (const entry of parse(file.text).body) if (entry instanceof ftl.Message) for (const id of referencesOf(entry).messages) referred.add(id);
  for (const { catalogue, messages: all } of messages) {
    for (const [id, message] of all) {
      if (!message.byHand || referred.has(id) || message.keys.some((key) => named.has(key))) continue;
      push(catalogue.unused ?? levels.unused, message.where, t({ id: "check-unused", msg: "{ $id }: unused (no code names it)" }, { id }), "unused", {
        path: message.path,
        id,
      });
    }
  }
  return problems;
}
