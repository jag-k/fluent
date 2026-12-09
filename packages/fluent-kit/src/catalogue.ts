import { t } from "./cli-l10n.js";
import { messageSource, normalizeText, shortHash } from "@jag-k/fluent";
import { ftl, invalidFtl, lineAt, parse, referencesOf, serialize, splitComment } from "./ftl.js";
import type { Place, Problem } from "./scan.js";
import { formatVarType, parseVarType, type VarType } from "./types.js";

/** A message as the code defines it (every place merged). */
export interface Extracted {
  id: string;
  explicit: boolean;
  text: string;
  notes: string[];
  /** Tells homonyms apart; the translator sees it (`@context`). */
  context?: string | undefined;
  places: Place[];
  /** Variables: what calls pass and what the text uses, with their types. */
  vars: Map<string, VarType>;
  /** From a source other than the code (a manifest, schemas): its text always wins, no `l10n-todo` (nothing to refine). */
  generated?: boolean | undefined;
}

/** The code's text as an FTL message, or the syntax error. */
export function codeMessage(id: string, text: string): ftl.Message | string {
  const resource = ftl.parse(messageSource(id, text), { withSpans: false });
  const [entry] = resource.body;
  if (entry instanceof ftl.Message && resource.body.length === 1) return entry;
  if (entry instanceof ftl.Junk)
    return entry.annotations.map((annotation) => annotation.message).join("; ") || t({ id: "catalogue-invalid-ftl", msg: "invalid FTL" });
  return t({ id: "catalogue-single-message", msg: "the text isn't one FTL message (a line that starts a new entry?)" });
}

/** `@code`: what a change of the code's text is detected by (no lock file). */
export const codeHash = (text: string): string => shortHash(normalizeText(text));

const firstFile = (text: string | undefined): string | undefined =>
  splitComment(text)
    .tool.get("used")
    ?.split(/,\s*/)[0]
    ?.replace(/:\d+$|#.*$/, "");

/**
 * The source catalogue in step with the code:
 *
 * - new message: the code's text verbatim; `l10n-todo` when it has variables;
 * - unchanged code text (`@code` matches): the value is left alone (refinements kept);
 * - changed code text: the value is reset to the new text, `l10n-todo` added;
 * - a message without `@code` that the code now names: adopted as is, `l10n-todo` added;
 * - gone from the code (has `@code`): dropped; a message no source gives
 *   (written by hand into the generated file): dropped too, with a warning
 *   (the file belongs to its sources whole);
 * - a generated message (a manifest, schemas) carries no tool lines: its
 *   source text always wins;
 * - `@note`/`@vars`/`@used`/`@code` lines rewritten, human lines kept.
 *
 * New messages go after the last one first used in the same file, or at the
 * end under a `## <file>` group. A generated message (`generated`: a
 * manifest, schemas) always takes the source's text, never `l10n-todo`.
 */
export interface SourceOptions {
  /** `@used` as `file:line` (default), each file once, or none. */
  used?: "line" | "file" | "none" | undefined;
}

export function updateSource(existing: string, messages: Map<string, Extracted>, where: string, problems: Problem[], options: SourceOptions = {}): string {
  const resource = parse(existing);
  const seen = new Set<string>();
  const body: ftl.Entry[] = [];
  for (const entry of resource.body) {
    if (entry instanceof ftl.Junk) {
      problems.push({
        level: "error",
        where: `${where}:${lineAt(existing, entry.span?.start ?? 0)}`,
        message: invalidFtl(entry),
      });
      body.push(entry);
      continue;
    }
    if (!(entry instanceof ftl.Message)) {
      body.push(entry);
      continue;
    }
    const found = messages.get(entry.id.name);
    const lines = splitComment(entry.comment?.content);
    if (!found) {
      if (!lines.tool.has("code"))
        problems.push({
          level: "warn",
          where: `${where}:${lineAt(existing, entry.span?.start ?? 0)}`,
          kind: "message in generated file",
          entry: { path: where, id: entry.id.name },
          message: t(
            { id: "catalogue-dropped", msg: "{ $id }: no source gives it, dropped (a generated file belongs to its sources: write it in another file)" },
            { id: entry.id.name },
          ),
        });
      continue;
    }
    seen.add(found.id);
    const hash = codeHash(found.text);
    let todo = lines.todo && !found.generated;
    let message = entry;
    const known = lines.tool.get("code");
    if (known !== hash) {
      if (known !== undefined || found.generated) {
        const fresh = codeMessage(found.id, found.text);
        if (typeof fresh === "string") {
          problems.push({ level: "error", where: placeOf(found), message: `${found.id}: ${fresh}` });
          body.push(entry);
          continue;
        }
        message = fresh;
      }
      todo = !found.generated;
    }
    message.comment = comment(lines.human, todo, found, options);
    body.push(message);
  }
  // New messages, by file then line.
  const fresh = [...messages.values()].filter((item) => !seen.has(item.id)).toSorted((a, b) => compare(a.places[0], b.places[0]));
  for (const item of fresh) {
    const message = codeMessage(item.id, item.text);
    if (typeof message === "string") {
      problems.push({ level: "error", where: placeOf(item), message: `${item.id}: ${message}` });
      continue;
    }
    message.comment = comment([], item.vars.size > 0 && !item.generated, item, options);
    const file = item.places[0]?.file;
    let at = -1;
    // A message's file: its first `@used`, else the `## file` group it's in (no `@used` written).
    let group: string | undefined;
    for (let index = 0; index < body.length; index++) {
      const entry = body[index];
      if (entry instanceof ftl.GroupComment) group = entry.content.trim();
      else if (entry instanceof ftl.Message && (firstFile(entry.comment?.content) ?? group) === file) at = index;
    }
    if (at >= 0) body.splice(at + 1, 0, message);
    else body.push(new ftl.GroupComment(file ?? ""), message);
  }
  resource.body = body;
  return serialize(resource);
}

function comment(human: string[], todo: boolean, found: Extracted, options: SourceOptions): ftl.Comment | null {
  // A generated message: the translator's note only (where it comes from is the file's business).
  if (found.generated) {
    const notes = [...human, ...found.notes];
    return notes.length ? new ftl.Comment(notes.join("\n")) : null;
  }
  const lines = [
    ...human,
    ...(todo ? ["l10n-todo"] : []),
    ...(found.context ? [`@context: ${found.context}`] : []),
    ...found.notes.flatMap((note) => note.split("\n").map((line) => `@note: ${line}`)),
    ...(found.vars.size ? [`@vars: ${[...found.vars].map(([name, type]) => `$${name} (${formatVarType(type)})`).join(", ")}`] : []),
    ...(options.used === "none" ? [] : [`@used: ${usedText(found.places, options.used)}`]),
    `@code: ${codeHash(found.text)}`,
  ];
  return new ftl.Comment(lines.join("\n"));
}

const compare = (a: Place | undefined, b: Place | undefined) => (a?.file ?? "").localeCompare(b?.file ?? "") || (a?.line ?? 0) - (b?.line ?? 0);

/** `file:line`, or the file alone when there's no line (a generated text's place: `manifest.json#settings.region.label`). */
const placeText = (place: Place) => (place.line ? `${place.file}:${place.line}` : place.at ? `${place.file}#${place.at}` : place.file);

/** `@used`: every place, or each file once (generated places as they are), in the order of use. */
const usedText = (places: Place[], used: SourceOptions["used"]) =>
  (used === "file" ? [...new Set(places.map((place) => (place.line ? place.file : placeText(place))))] : places.map(placeText)).join(", ");

export const placeOf = (item: { places: Place[] }) => (item.places[0] ? placeText(item.places[0]) : "");

/** Ids the source catalogue defines (messages and their attributes as `id.attr`), with their variables' types from `@vars` or the FTL. */
export function sourceIds(text: string): Map<string, Map<string, VarType>> {
  const out = new Map<string, Map<string, VarType>>();
  for (const entry of parse(text).body) {
    if (!(entry instanceof ftl.Message)) continue;
    // Each part takes the variables it uses (an attribute is formatted on its own), typed by `@vars` where declared.
    const all = varsOf(entry);
    const own = (node: ftl.BaseNode | null) =>
      new Map([...(node ? syntacticVars(node) : new Map<string, VarType>())].map(([name, type]) => [name, all.get(name) ?? type]));
    // The value: what it uses plus what `@vars` declares (the code's call passes those, used or not).
    const declared = splitComment(entry.comment?.content).tool.has("vars");
    out.set(entry.id.name, entry.attributes.length && !declared ? own(entry.value) : all);
    for (const attribute of entry.attributes) out.set(`${entry.id.name}.${attribute.id.name}`, own(attribute.value));
  }
  return out;
}

/** A source message's variables: `@vars` when the tool wrote it, else read from the FTL (a plural selector or `NUMBER()` → number). */
export function varsOf(entry: ftl.Message): Map<string, VarType> {
  const declared = splitComment(entry.comment?.content).tool.get("vars");
  const out = new Map<string, VarType>();
  if (declared) for (const match of declared.matchAll(/\$([a-zA-Z][\w-]*) \(([^)]*)\)/g)) out.set(match[1] ?? "", parseVarType(match[2] ?? ""));
  for (const [name, type] of syntacticVars(entry)) if (!out.has(name)) out.set(name, type);
  return out;
}

/** Types an FTL pattern implies: a selector keyed by plural categories or `NUMBER()` → number, `DATETIME()` → date. */
export function syntacticVars(node: ftl.BaseNode): Map<string, VarType> {
  const refs = referencesOf(node);
  const out = new Map<string, VarType>();
  for (const name of refs.variables) out.set(name, { kind: "unknown" });
  for (const selector of refs.selectors)
    if (selector.keys.some((key) => /^\d/.test(key) || ["zero", "one", "two", "few", "many"].includes(key))) out.set(selector.variable, { kind: "number" });
  for (const name of refs.numbers) out.set(name, { kind: "number" });
  for (const name of refs.dates) out.set(name, { kind: "date" });
  return out;
}
