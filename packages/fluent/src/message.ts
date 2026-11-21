import { messageId, normalizeText } from "./hash.js";
import type { Literal, VarsOf } from "./vars.js";

declare const VARS: unique symbol;

/**
 * A message: its id and, when the code has it, its text (an FTL pattern:
 * `{ $count }`, `{ -term }`, `<link>…</link>`, `.title = …` lines for
 * attributes). `V` = its variables, so `t(message, args)` checks the args.
 */
export interface Message<V extends string = string> {
  readonly id: string;
  readonly msg?: string | undefined;
  readonly context?: string | undefined;
  /** Type-only: the variables. */
  readonly [VARS]?: V;
}

/** `t({ id, msg, context, comment }, args)`: what a call can give. */
export interface Descriptor<S extends string = string> {
  /** Explicit id (kebab-case); generated from `msg` + `context` when absent. */
  readonly id?: string | undefined;
  /** The text in the source language, an FTL pattern. */
  readonly msg: S;
  /** Tells homonyms apart (changes the generated id). */
  readonly context?: string | undefined;
  /** The translator's comment; only `l10n extract` reads it. */
  readonly comment?: string | undefined;
  /**
   * One widget's other texts (`hint`, `placeholder`, `aria-label`…), the
   * message's attributes. `msg` gives each as a field: `t(font.hint)`,
   * `t(font["aria-label"])`; `t.byId("<id>.hint")` too. Literals, like `msg`.
   */
  readonly attributes?: Readonly<Record<string, string>> | undefined;
}

/** Fields of a message an attribute can't be named after (`font.id` is the message's id). */
const RESERVED = ["id", "msg", "context"] as const;
type Reserved = (typeof RESERVED)[number];

/** The attributes as given: literal texts, no reserved name (a readable error at the name). */
type CheckedAttributes<A> = {
  readonly [K in keyof A]: K extends Reserved ? `attribute "${K & string}" is a field of the message: name it otherwise` : Literal<A[K] & string>;
};

/** A message defined with attributes: each one a message of its own (`<id>.<name>`), its variables its own. */
export type WithAttributes<V extends string, A> = Message<V> & { readonly [K in keyof A & string]: Message<VarsOf<A[K] & string>> };

/** The text with its attributes as FTL attribute lines (`.hint = …`), what the catalogue gets. */
export function withAttributes(text: string, attributes: Readonly<Record<string, string>> | undefined): string {
  const lines = Object.entries(attributes ?? {}).map(([name, value]) => `.${name} = ${value}`);
  return lines.length ? [text, ...lines].join("\n") : text;
}

/**
 * `msg("Bot commands")` or `msg({ id, msg, context, comment, attributes })`:
 * a message defined ahead (one widget's texts, tables, texts named by data),
 * translated where shown: `t(font)`, `t(font.hint)`.
 */
export function msg<const S extends string>(text: Literal<S>): Message<VarsOf<S>>;
export function msg<const S extends string, const A extends Readonly<Record<string, string>>>(
  descriptor: Omit<Descriptor<Literal<S>>, "attributes"> & { readonly attributes: CheckedAttributes<A> },
): WithAttributes<VarsOf<S>, A>;
export function msg<const S extends string>(descriptor: Omit<Descriptor<Literal<S>>, "attributes"> & { readonly attributes?: undefined }): Message<VarsOf<S>>;
export function msg(input: string | Descriptor): Message {
  const message = toMessage(input);
  if (typeof input === "string" || !input.attributes) return Object.freeze(message);
  const parts: Record<string, Message> = {};
  for (const name of Object.keys(input.attributes)) {
    if ((RESERVED as readonly string[]).includes(name)) throw new Error(`l10n: attribute "${name}" of ${message.id} is a field of the message`);
    // The attribute's id names the message's attribute; its text is the whole message's (what the fallback compiles).
    parts[name] = Object.freeze({ ...message, id: `${message.id}.${name}` });
  }
  return Object.freeze({ ...message, ...parts });
}

/** A call's first argument as a message: a text, a descriptor or a message. */
export function toMessage(input: string | Descriptor | Message): Message {
  if (typeof input === "string") return { id: messageId(input), msg: input };
  if (!("msg" in input) || !("attributes" in input) || !input.attributes) return toPlainMessage(input);
  return toPlainMessage({ ...input, msg: withAttributes(input.msg, input.attributes) });
}

function toPlainMessage(input: Descriptor | Message): Message {
  if ("id" in input && input.id !== undefined)
    return input.context === undefined ? { id: input.id, msg: input.msg } : { id: input.id, msg: input.msg, context: input.context };
  const text = input.msg ?? "";
  return input.context === undefined ? { id: messageId(text), msg: text } : { id: messageId(text, input.context), msg: text, context: input.context };
}

/**
 * `id = pattern` as FTL from the code's text: the text's own indentation
 * dropped (a template literal indented with the code), every line after the
 * first indented, so selectors, multi-line values and `.attr = …` lines work.
 */
export function messageSource(id: string, text: string): string {
  const lines = normalizeText(text).split("\n");
  // A value starting with an attribute line (no value) or empty: `id =` then the lines.
  const first = lines[0]?.startsWith(".") ? "" : (lines.shift() ?? "");
  const rest = lines;
  return [`${id} =${first ? ` ${first}` : ""}`, ...rest.map((line) => (line ? `    ${line}` : ""))].join("\n");
}
