import { t } from "./cli-l10n.js";
import * as ftl from "@fluent/syntax";
import { normalizeText } from "@jag-k/fluent";

/** What an FTL entry refers to: variables, terms, messages, functions, selectors (with their variant keys). */
export interface References {
  variables: Set<string>;
  terms: Set<string>;
  messages: Set<string>;
  functions: Set<string>;
  /** `{ $x -> [a] … }`: the variable and its keys. */
  selectors: Array<{ variable: string; keys: string[] }>;
  /** Variables passed to `NUMBER()` / `DATETIME()`. */
  numbers: Set<string>;
  dates: Set<string>;
}

export function referencesOf(node: ftl.BaseNode): References {
  const out: References = {
    variables: new Set(),
    terms: new Set(),
    messages: new Set(),
    functions: new Set(),
    selectors: [],
    numbers: new Set(),
    dates: new Set(),
  };
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (!(value instanceof ftl.BaseNode)) return;
    if (value instanceof ftl.Comment) return;
    if (value instanceof ftl.VariableReference) out.variables.add(value.id.name);
    else if (value instanceof ftl.TermReference) out.terms.add(value.id.name);
    else if (value instanceof ftl.MessageReference) out.messages.add(value.id.name);
    else if (value instanceof ftl.FunctionReference) {
      out.functions.add(value.id.name);
      for (const argument of value.arguments.positional)
        if (argument instanceof ftl.VariableReference)
          (value.id.name === "NUMBER" ? out.numbers : value.id.name === "DATETIME" ? out.dates : new Set<string>()).add(argument.id.name);
    } else if (value instanceof ftl.SelectExpression && value.selector instanceof ftl.VariableReference)
      out.selectors.push({
        variable: value.selector.id.name,
        keys: value.variants.map((variant) => (variant.key instanceof ftl.Identifier ? variant.key.name : variant.key.value)),
      });
    for (const [key, child] of Object.entries(value)) if (key !== "span" && key !== "comment" && typeof child === "object") visit(child);
  };
  visit(node);
  return out;
}

/** CLDR plural categories: a selector keyed by them is a plural. */
export const PLURAL_KEYS = new Set(["zero", "one", "two", "few", "many", "other"]);

/**
 * Named tags in a text (`<link>…</link>`, `<key/>`). As the run time reads
 * markup: a tag never closed (`.../<name>.<field>`, a placeholder) is text.
 */
export function tagsOf(text: string): Set<string> {
  const opened = new Set<string>();
  const closed = new Set<string>();
  const tags = new Set<string>();
  for (const [, closing, name = "", selfClosing] of text.matchAll(/<(\/?)([a-zA-Z][\w-]*)\s*(\/?)>/g))
    if (selfClosing) tags.add(name);
    else (closing ? closed : opened).add(name);
  for (const name of opened) if (closed.has(name)) tags.add(name);
  return tags;
}

const serializer = new ftl.FluentSerializer();

/** The message's value and attributes as FTL text, without id and comment (what a stamp records, what's compared). */
export function patternText(message: ftl.Message | ftl.Term): string {
  const bare = message.clone() as ftl.Message;
  bare.comment = null;
  const text = serializer.serializeEntry(bare);
  return normalizeText(text.replace(/^-?[a-zA-Z][\w-]*[ \t]*=/, ""));
}

/** A comment's lines split into tool-owned (`@key: …`, `l10n-todo`) and human ones. */
export interface CommentLines {
  human: string[];
  tool: Map<string, string>;
  todo: boolean;
  /** Translation stamp: the source text it was made from (`<sourceLocale>: …` lines). */
  stamp: string[];
}

export function splitComment(content: string | undefined, stampLocale?: string): CommentLines {
  const out: CommentLines = { human: [], tool: new Map(), todo: false, stamp: [] };
  for (const line of (content ?? "").split("\n")) {
    if (!line && !content) continue;
    const tool = /^@([a-z]+):\s?(.*)$/.exec(line);
    if (tool) out.tool.set(tool[1] ?? "", out.tool.has(tool[1] ?? "") ? `${out.tool.get(tool[1] ?? "")}\n${tool[2] ?? ""}` : (tool[2] ?? ""));
    else if (line.trim() === "l10n-todo") out.todo = true;
    else if (stampLocale && line.startsWith(`${stampLocale}: `)) out.stamp.push(line.slice(stampLocale.length + 2));
    else if (stampLocale && line === `${stampLocale}:`) out.stamp.push("");
    else out.human.push(line);
  }
  return out;
}

export const parse = (text: string): ftl.Resource => ftl.parse(text, { withSpans: true });

/** A resource as FTL, a blank line between entries (the serializer packs them). */
export const serialize = (resource: ftl.Resource): string =>
  resource.body
    .map((entry) => serializer.serializeEntry(entry).replace(/\n+$/, ""))
    .filter(Boolean)
    .join("\n\n")
    .concat(resource.body.length ? "\n" : "");

export const entryId = (entry: ftl.Message | ftl.Term): string => (entry instanceof ftl.Term ? `-${entry.id.name}` : entry.id.name);

/** Splice edits in parser order, leaving the rest of the catalogue as written. */
export function editFtl(text: string, edits: readonly { start: number; end: number; text: string }[]): string {
  let cursor = 0;
  const chunks: string[] = [];
  for (const edit of edits) {
    chunks.push(text.slice(cursor, edit.start), edit.text);
    cursor = edit.end;
  }
  return chunks.join("") + text.slice(cursor);
}

/** 1-based line of an offset. */
export function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset && index < text.length; index++) if (text[index] === "\n") line++;
  return line;
}

export { ftl };

export function invalidFtl(entry: ftl.Junk): string {
  return t({ id: "check-invalid-ftl", msg: "invalid FTL: { $detail }" }, { detail: entry.annotations.map((annotation) => annotation.message).join("; ") });
}
