import type { Level } from "./config.js";
import { codeMessage, type Extracted, varsOf } from "./catalogue.js";
import { entryId, ftl, lineAt, PLURAL_KEYS, parse, patternText, referencesOf, serialize, splitComment, tagsOf } from "./ftl.js";
import type { Problem } from "./scan.js";
import type { VarType } from "./types.js";

export interface CheckLevels {
  missing: Level;
  fallback: Level;
  todo: Level;
  stale: Level;
  source: Level;
  unused: Level;
  hardcoded: Level;
}

const BUILTIN_FUNCTIONS = new Set(["NUMBER", "DATETIME"]);

export const push = (problems: Problem[], level: Level, where: string, message: string) => {
  if (level !== "off") problems.push({ level, where, message });
};

const stricter = (a: Level, b: Level): Level => (a === "error" || b === "error" ? "error" : a === "warn" || b === "warn" ? "warn" : "off");

/** Variable problems of one pattern against the variables the code passes (with types). */
function checkVariables(node: ftl.BaseNode, vars: Map<string, VarType>, id: string, where: string, problems: Problem[], what: string) {
  const refs = referencesOf(node);
  for (const name of refs.variables)
    if (!vars.has(name)) problems.push({ level: "error", where, message: `${id}: ${what} uses $${name}, the code doesn't pass it` });
  for (const selector of refs.selectors) {
    const type = vars.get(selector.variable);
    const plural = selector.keys.some((key) => PLURAL_KEYS.has(key) && key !== "other");
    if (plural && type && (type.kind === "string" || type.kind === "date" || type.kind === "list"))
      problems.push({ level: "error", where, message: `${id}: ${what} selects plural forms on $${selector.variable}, a ${type.kind}` });
    if (type?.kind === "string" && type.values?.length)
      for (const key of selector.keys)
        if (key !== "other" && !type.values.includes(key))
          problems.push({
            level: "error",
            where,
            message: `${id}: ${what}'s variant [${key}] isn't a value of $${selector.variable} (${type.values.join(", ")})`,
          });
  }
}

/** The plural categories a locale's rules select (`[zero]` never is in Russian or English), in CLDR order (ICU versions order them differently). */
const categories = new Map<string, Set<string>>();
function pluralCategories(locale: string): Set<string> {
  let known = categories.get(locale);
  if (!known) {
    const selected = new Set<string>(new Intl.PluralRules(locale).resolvedOptions().pluralCategories);
    known = new Set([...PLURAL_KEYS].filter((key) => selected.has(key)));
    categories.set(locale, known);
  }
  return known;
}

/** A plural selector's variants the locale never selects (an exact number like `[0]` is what's meant then). */
function checkPluralKeys(node: ftl.BaseNode, locale: string, id: string, where: string, problems: Problem[], what: string) {
  const selects = pluralCategories(locale);
  for (const selector of referencesOf(node).selectors) {
    const plural =
      selector.keys.every((key) => PLURAL_KEYS.has(key) || /^-?\d+(\.\d+)?$/.test(key)) && selector.keys.some((key) => PLURAL_KEYS.has(key) && key !== "other");
    if (!plural) continue;
    for (const key of selector.keys)
      if (PLURAL_KEYS.has(key) && !selects.has(key))
        problems.push({
          level: "warn",
          where,
          message: `${id}: ${what}'s variant [${key}] on $${selector.variable} is never selected in ${locale} (it has ${[...selects].join(", ")}; an exact number is [0])`,
        });
  }
}

/** The translation's shape against the source's: a value on one side only, an attribute missing or extra. */
function checkShape(original: ftl.Message, entry: ftl.Message, id: string, where: string, problems: Problem[], missing: Level) {
  if (original.value && !entry.value) push(problems, missing, where, `${id}: the value is missing (the source has one)`);
  if (!original.value && entry.value) problems.push({ level: "warn", where, message: `${id}: has a value, the source has only attributes (it never shows)` });
  const want = new Set(original.attributes.map((attribute) => attribute.id.name));
  const got = new Set(entry.attributes.map((attribute) => attribute.id.name));
  for (const name of want) if (!got.has(name)) push(problems, missing, where, `${id}.${name}: missing`);
  for (const name of got) if (!want.has(name)) problems.push({ level: "warn", where, message: `${id}.${name}: not in the source (it never shows)` });
}

function checkReferences(
  node: ftl.BaseNode,
  terms: Set<string>,
  messages: Set<string>,
  functions: Set<string>,
  id: string,
  where: string,
  problems: Problem[],
  what: string,
) {
  const refs = referencesOf(node);
  for (const term of refs.terms) if (!terms.has(term)) problems.push({ level: "error", where, message: `${id}: ${what} refers to an unknown term -${term}` });
  for (const message of refs.messages)
    if (!messages.has(message)) problems.push({ level: "error", where, message: `${id}: ${what} refers to an unknown message ${message}` });
  for (const fn of refs.functions)
    if (!BUILTIN_FUNCTIONS.has(fn) && !functions.has(fn)) problems.push({ level: "error", where, message: `${id}: ${what} calls an unknown function ${fn}()` });
}

const termNames = (text: string) => new Set(parse(text).body.flatMap((entry) => (entry instanceof ftl.Term ? [entry.id.name] : [])));

/** One file of a catalogue. */
export interface CatalogueFile {
  path: string;
  text: string;
}

export interface CatalogueTexts {
  /** The source catalogue as written: one file, or several (a catalogue written by hand). */
  source: CatalogueFile[];
  /** The source locale's terms. */
  sourceTerms?: string | undefined;
  /** Translations by locale: their files (none = the catalogue is missing; `where` names it then) and terms. */
  translations: Array<{ locale: string; where: string; files: CatalogueFile[]; terms?: string | undefined }>;
  sourceLocale: string;
  /** What the code defines (for the variables it passes and "needs more than the code's text"). */
  extracted: Map<string, Extracted>;
  /** Written by hand (texts named by id, none in the code): a missing translation falls back to the source as any other. */
  byHand?: boolean | undefined;
  functions: string[];
}

/** Every entry of a set of files, with where it is; an id defined twice is reported (the first file wins, as at run time). */
function entriesOf(files: CatalogueFile[], problems: Problem[]) {
  const out: Array<{ entry: ftl.Entry; where: string }> = [];
  const seen = new Map<string, string>();
  for (const file of files) {
    for (const entry of parse(file.text).body) {
      const where = `${file.path}:${lineAt(file.text, entry.span?.start ?? 0)}`;
      if (entry instanceof ftl.Message || entry instanceof ftl.Term) {
        const id = entryId(entry);
        const first = seen.get(id);
        if (first !== undefined) {
          problems.push({ level: "error", where, message: `${id}: also defined at ${first} (that one is used)` });
          continue;
        }
        seen.set(id, where);
      }
      out.push({ entry, where });
    }
  }
  return out;
}

/** The source catalogue and every translation: see `l10n check` in the plan. */
export function checkCatalogue(texts: CatalogueTexts, levels: CheckLevels): Problem[] {
  const problems: Problem[] = [];
  const source = entriesOf(texts.source, problems);
  const functions = new Set(texts.functions);
  const sourceMessages = new Map<string, ftl.Message>();
  for (const { entry } of source) if (entry instanceof ftl.Message) sourceMessages.set(entry.id.name, entry);
  const messageIds = new Set(sourceMessages.keys());
  const sourceTermNames = termNames(texts.sourceTerms ?? "");
  for (const { entry } of source) if (entry instanceof ftl.Term) sourceTermNames.add(entry.id.name);

  for (const { entry, where } of source) {
    if (entry instanceof ftl.Junk) {
      problems.push({ level: "error", where, message: `invalid FTL: ${entry.annotations.map((annotation) => annotation.message).join("; ")}` });
      continue;
    }
    if (!(entry instanceof ftl.Message)) continue;
    const lines = splitComment(entry.comment?.content);
    if (lines.todo) push(problems, levels.todo, where, `${entry.id.name}: l10n-todo left (check plural/gender forms, then remove the line)`);
    const found = texts.extracted.get(entry.id.name);
    // A refinement may use only what the code passes; hand-written messages declare nothing to check against.
    if (found) checkVariables(entry, found.vars, entry.id.name, where, problems, "the source");
    checkReferences(entry, sourceTermNames, messageIds, functions, entry.id.name, where, problems, "the source");
    checkPluralKeys(entry, texts.sourceLocale, entry.id.name, where, problems, "the source");
  }

  for (const translation of texts.translations) {
    if (!translation.files.length) {
      push(problems, levels.missing, translation.where, "the catalogue is missing");
      continue;
    }
    const entries = entriesOf(translation.files, problems);
    const terms = termNames(translation.terms ?? "");
    for (const { entry } of entries) if (entry instanceof ftl.Term) terms.add(entry.id.name);
    const own = new Set(entries.flatMap(({ entry }) => (entry instanceof ftl.Message ? [entry.id.name] : [])));
    const seen = new Set<string>();
    for (const { entry, where: at } of entries) {
      if (entry instanceof ftl.Junk) {
        problems.push({ level: "error", where: at, message: `invalid FTL: ${entry.annotations.map((annotation) => annotation.message).join("; ")}` });
        continue;
      }
      if (!(entry instanceof ftl.Message)) continue;
      const id = entryId(entry);
      seen.add(id);
      const original = sourceMessages.get(id);
      if (!original) {
        problems.push({ level: "warn", where: at, message: `${id}: obsolete (not in the source catalogue)` });
        continue;
      }
      const stamp = splitComment(entry.comment?.content, texts.sourceLocale).stamp;
      if (!stamp.length) problems.push({ level: "warn", where: at, message: `${id}: not stamped (run \`l10n stamp ${translation.locale}\` once reviewed)` });
      else if (stamp.join("\n") !== patternText(original))
        push(problems, levels.stale, at, `${id}: the source changed since it was translated (was: ${stamp.join(" ⏎ ")})`);
      checkVariables(entry, varsOf(original), id, at, problems, "the translation");
      checkShape(original, entry, id, at, problems, levels.missing);
      checkPluralKeys(entry, translation.locale, id, at, problems, "the translation");
      checkReferences(entry, terms, new Set([...messageIds, ...own]), functions, id, at, problems, "the translation");
      const want = tagsOf(patternText(original));
      const got = tagsOf(patternText(entry));
      for (const tag of got)
        if (!want.has(tag)) problems.push({ level: "warn", where: at, message: `${id}: <${tag}> isn't an element the code gives (it shows as text)` });
      for (const tag of want) if (!got.has(tag)) problems.push({ level: "warn", where: at, message: `${id}: <${tag}> from the source is missing` });
    }
    for (const [id, original] of sourceMessages) {
      if (seen.has(id)) continue;
      const found = texts.extracted.get(id);
      const more = !texts.byHand && needsMore(original, found);
      push(
        problems,
        more ? stricter(levels.missing, levels.fallback) : levels.missing,
        translation.where,
        `${id}: missing${more ? " (its source needs more than the code's text: terms or a refinement)" : ""}`,
      );
    }
  }
  return problems;
}

/** Whether showing the source needs more than the code's text: it uses terms, or the source catalogue refined it. */
function needsMore(original: ftl.Message, found: Extracted | undefined): boolean {
  if (referencesOf(original).terms.size) return true;
  if (!found) return true; // hand-written: the code has no text at all
  const code = codeMessage(original.id.name, found.text);
  return typeof code === "string" || patternText(code) !== patternText(original);
}

/**
 * `l10n stamp <locale>`: above each translated message, the source text it
 * was made from (`# en: …`, one line per source line); a later change of
 * the source makes it stale. The translator's other comment lines stay.
 */
export function stampTranslation(sourceText: string, translationText: string, sourceLocale: string): string {
  const sources = new Map<string, ftl.Message>();
  // The first definition wins, as at run time.
  for (const entry of parse(sourceText).body) if (entry instanceof ftl.Message && !sources.has(entry.id.name)) sources.set(entry.id.name, entry);
  const translation = parse(translationText);
  for (const entry of translation.body) {
    if (!(entry instanceof ftl.Message)) continue;
    const original = sources.get(entry.id.name);
    if (!original) continue;
    const lines = splitComment(entry.comment?.content, sourceLocale);
    const stamp = patternText(original)
      .split("\n")
      .map((line) => `${sourceLocale}: ${line}`.trimEnd());
    entry.comment = new ftl.Comment(
      [...lines.human.filter((line) => line !== ""), ...[...lines.tool].map(([key, value]) => `@${key}: ${value}`), ...stamp].join("\n"),
    );
  }
  return serialize(translation);
}
