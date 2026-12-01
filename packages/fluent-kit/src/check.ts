import { t } from "./cli-l10n.js";
import type { Level } from "./config.js";
import { codeMessage, type Extracted, varsOf } from "./catalogue.js";
import { entryId, ftl, invalidFtl, lineAt, PLURAL_KEYS, parse, patternText, referencesOf, splitComment, tagsOf } from "./ftl.js";
import type { Problem } from "./scan.js";
import { planStamps } from "./translations.js";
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

export const push = (problems: Problem[], level: Level, where: string, message: string, kind?: string, entry?: Problem["entry"]) => {
  if (level !== "off") problems.push({ level, where, message, kind, entry });
};

const stricter = (a: Level, b: Level): Level => (a === "error" || b === "error" ? "error" : a === "warn" || b === "warn" ? "warn" : "off");

/** Variable problems of one pattern against the variables the code passes (with types). */
function checkVariables(node: ftl.BaseNode, vars: Map<string, VarType>, id: string, where: string, problems: Problem[], what: string) {
  const refs = referencesOf(node);
  for (const name of refs.variables)
    if (!vars.has(name))
      problems.push({
        level: "error",
        where,
        message: t({ id: "check-unknown-variable", msg: "{ $id }: { $what } uses ${ $name }, the code doesn't pass it" }, { id, what, name }),
      });
  for (const selector of refs.selectors) {
    const type = vars.get(selector.variable);
    const plural = selector.keys.some((key) => PLURAL_KEYS.has(key) && key !== "other");
    if (plural && type && (type.kind === "string" || type.kind === "date" || type.kind === "list"))
      problems.push({
        level: "error",
        where,
        message: t(
          { id: "check-plural-type", msg: "{ $id }: { $what } selects plural forms on ${ $variable }, a { $type }" },
          { id, what, variable: selector.variable, type: type.kind },
        ),
      });
    if (type?.kind === "string" && type.values?.length)
      for (const key of selector.keys)
        if (key !== "other" && !type.values.includes(key))
          problems.push({
            level: "error",
            where,
            message: t(
              { id: "check-variant-value", msg: "{ $id }: { $what }'s variant [{ $key }] isn't a value of ${ $variable } ({ $values })" },
              { id, what, key, variable: selector.variable, values: type.values.join(", ") },
            ),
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
function checkPluralKeys(node: ftl.BaseNode, locale: string, entry: { path: string; id: string }, where: string, problems: Problem[], what: string) {
  const { id } = entry;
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
          kind: "unreachable plural variant",
          entry,
          message: t(
            {
              id: "check-plural-variant",
              msg: "{ $id }: { $what }'s variant [{ $key }] on ${ $variable } is never selected in { $locale } (it has { $categories }; an exact number is [0])",
            },
            { id, what, key, variable: selector.variable, locale, categories: [...selects].join(", ") },
          ),
        });
  }
}

/** The translation's shape against the source's: a value on one side only, an attribute missing or extra. */
function checkShape(original: ftl.Message, entry: ftl.Message, target: { path: string; id: string }, where: string, problems: Problem[], missing: Level) {
  const { id } = target;
  if (original.value && !entry.value)
    push(
      problems,
      missing,
      where,
      t({ id: "check-missing-value", msg: "{ $id }: the value is missing (the source has one)" }, { id }),
      "missing value",
      target,
    );
  if (!original.value && entry.value)
    push(
      problems,
      "warn",
      where,
      t({ id: "check-extra-value", msg: "{ $id }: has a value, the source has only attributes (it never shows)" }, { id }),
      "extra value",
      target,
    );
  const want = new Set(original.attributes.map((attribute) => attribute.id.name));
  const got = new Set(entry.attributes.map((attribute) => attribute.id.name));
  for (const name of want)
    if (!got.has(name))
      push(problems, missing, where, t({ id: "check-missing-attribute", msg: "{ $id }.{ $name }: missing" }, { id, name }), "missing attribute", target);
  for (const name of got)
    if (!want.has(name))
      push(
        problems,
        "warn",
        where,
        t({ id: "check-extra-attribute", msg: "{ $id }.{ $name }: not in the source (it never shows)" }, { id, name }),
        "extra attribute",
        target,
      );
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
  for (const term of refs.terms)
    if (!terms.has(term))
      problems.push({
        level: "error",
        where,
        message: t({ id: "check-unknown-term", msg: "{ $id }: { $what } refers to an unknown term -{ $term }" }, { id, what, term }),
      });
  for (const message of refs.messages)
    if (!messages.has(message))
      problems.push({
        level: "error",
        where,
        message: t({ id: "check-unknown-message", msg: "{ $id }: { $what } refers to an unknown message { $message }" }, { id, what, message }),
      });
  for (const fn of refs.functions)
    if (!BUILTIN_FUNCTIONS.has(fn) && !functions.has(fn))
      problems.push({
        level: "error",
        where,
        message: t({ id: "check-unknown-function", msg: "{ $id }: { $what } calls an unknown function { $fn }()" }, { id, what, fn }),
      });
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
  const out: Array<{ entry: ftl.Entry; path: string; where: string }> = [];
  const seen = new Map<string, string>();
  for (const file of files) {
    for (const entry of parse(file.text).body) {
      const where = `${file.path}:${lineAt(file.text, entry.span?.start ?? 0)}`;
      if (entry instanceof ftl.Message || entry instanceof ftl.Term) {
        const id = entryId(entry);
        const first = seen.get(id);
        if (first !== undefined) {
          problems.push({
            level: "error",
            where,
            message: t({ id: "check-duplicate", msg: "{ $id }: also defined at { $first } (that one is used)" }, { id, first }),
          });
          continue;
        }
        seen.set(id, where);
      }
      out.push({ entry, path: file.path, where });
    }
  }
  return out;
}

/** The source catalogue and every translation: see `l10n check` in the plan. */
export function checkCatalogue(texts: CatalogueTexts, levels: CheckLevels): Problem[] {
  const problems: Problem[] = [];
  const source = entriesOf(texts.source, problems);
  const functions = new Set(texts.functions);
  const sourceMessages = new Map<string, { entry: ftl.Message; path: string }>();
  for (const { entry, path } of source) if (entry instanceof ftl.Message) sourceMessages.set(entry.id.name, { entry, path });
  const messageIds = new Set(sourceMessages.keys());
  const sourceTermNames = termNames(texts.sourceTerms ?? "");
  for (const { entry } of source) if (entry instanceof ftl.Term) sourceTermNames.add(entry.id.name);

  const sourceLabel = t({ id: "check-source-label", msg: "the source" });
  const translationLabel = t({ id: "check-translation-label", msg: "the translation" });
  for (const { entry, path, where } of source) {
    if (entry instanceof ftl.Junk) {
      problems.push({ level: "error", where, message: invalidFtl(entry) });
      continue;
    }
    if (!(entry instanceof ftl.Message)) continue;
    const lines = splitComment(entry.comment?.content);
    const target = { path, id: entry.id.name };
    if (lines.todo)
      push(
        problems,
        levels.todo,
        where,
        t({ id: "check-todo", msg: "{ $id }: l10n-todo left (check plural/gender forms, then remove the line)" }, { id: entry.id.name }),
        "l10n-todo left",
        target,
      );
    const found = texts.extracted.get(entry.id.name);
    // A refinement may use only what the code passes; hand-written messages declare nothing to check against.
    if (found) checkVariables(entry, found.vars, entry.id.name, where, problems, sourceLabel);
    checkReferences(entry, sourceTermNames, messageIds, functions, entry.id.name, where, problems, sourceLabel);
    checkPluralKeys(entry, texts.sourceLocale, target, where, problems, sourceLabel);
  }

  for (const translation of texts.translations) {
    if (!translation.files.length) {
      push(problems, levels.missing, translation.where, t({ id: "check-missing-catalogue", msg: "the catalogue is missing" }), "missing catalogue");
      continue;
    }
    const entries = entriesOf(translation.files, problems);
    const terms = termNames(translation.terms ?? "");
    for (const { entry } of entries) if (entry instanceof ftl.Term) terms.add(entry.id.name);
    const own = new Set(entries.flatMap(({ entry }) => (entry instanceof ftl.Message ? [entry.id.name] : [])));
    const seen = new Set<string>();
    for (const { entry, path, where: at } of entries) {
      if (entry instanceof ftl.Junk) {
        problems.push({ level: "error", where: at, message: invalidFtl(entry) });
        continue;
      }
      if (!(entry instanceof ftl.Message)) continue;
      const id = entryId(entry);
      const target = { path, id };
      seen.add(id);
      const original = sourceMessages.get(id)?.entry;
      if (!original) {
        push(problems, "warn", at, t({ id: "check-obsolete", msg: "{ $id }: obsolete (not in the source catalogue)" }, { id }), "obsolete", target);
        continue;
      }
      const stamp = splitComment(entry.comment?.content, texts.sourceLocale).stamp;
      if (!stamp.length)
        push(
          problems,
          "warn",
          at,
          t({ id: "check-not-stamped", msg: "{ $id }: not stamped (run `l10n stamp { $locale } { $id }` once reviewed)" }, { id, locale: translation.locale }),
          "not stamped",
          target,
        );
      else if (stamp.join("\n") !== patternText(original))
        push(
          problems,
          levels.stale,
          at,
          t({ id: "check-stale", msg: "{ $id }: the source changed since it was translated (was: { $previous })" }, { id, previous: stamp.join(" ⏎ ") }),
          "stale",
          target,
        );
      checkVariables(entry, varsOf(original), id, at, problems, translationLabel);
      checkShape(original, entry, target, at, problems, levels.missing);
      checkPluralKeys(entry, translation.locale, target, at, problems, translationLabel);
      checkReferences(entry, terms, new Set([...messageIds, ...own]), functions, id, at, problems, translationLabel);
      const want = tagsOf(patternText(original));
      const got = tagsOf(patternText(entry));
      for (const tag of got)
        if (!want.has(tag))
          push(
            problems,
            "warn",
            at,
            t({ id: "check-extra-element", msg: "{ $id }: <{ $tag }> isn't an element the code gives (it shows as text)" }, { id, tag }),
            "extra element",
            target,
          );
      for (const tag of want)
        if (!got.has(tag))
          push(
            problems,
            "warn",
            at,
            t({ id: "check-missing-element", msg: "{ $id }: <{ $tag }> from the source is missing" }, { id, tag }),
            "missing element",
            target,
          );
    }
    for (const [id, { entry: original, path }] of sourceMessages) {
      if (seen.has(id)) continue;
      const found = texts.extracted.get(id);
      const more = !texts.byHand && needsMore(original, found);
      push(
        problems,
        more ? stricter(levels.missing, levels.fallback) : levels.missing,
        translation.where,
        more
          ? t({ id: "check-missing-refined", msg: "{ $id }: missing (its source needs more than the code's text: terms or a refinement)" }, { id })
          : t({ id: "check-missing", msg: "{ $id }: missing" }, { id }),
        "missing message",
        { path, id },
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
  return planStamps(sourceText, translationText, sourceLocale).text;
}
