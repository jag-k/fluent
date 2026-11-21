import type { FluentVariable } from "@fluent/bundle";
import type { Catalogues } from "./index.js";
import type { L10n } from "./l10n.js";
import { type Descriptor, type Message, toMessage } from "./message.js";
import type { ArgsFor, Literal, ValidId, VarsOf } from "./vars.js";

type IdOf<C extends string> = C extends keyof Catalogues ? keyof Catalogues[C] & string : string;

/** The variables of `I` in the catalogues of `C` that have it (`never` when none is declared). */
type ArgsOf<C extends string, I extends string> = C extends keyof Catalogues ? (I extends keyof Catalogues[C] ? Catalogues[C][I] : never) : never;

type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (x: infer R) => void ? R : never;
type IsUnion<T> = [T] extends [UnionToIntersection<T>] ? false : true;

/**
 * The args of one id are checked exactly; a union of ids (`` `x-${kind}` ``) takes any variables: each member
 * wants its own, the call can't say which, and Fluent ignores the ones a message doesn't use.
 */
type ByIdArgs<C extends string, I extends string> = [ArgsOf<C, I>] extends [never]
  ? [args?: Record<string, FluentVariable>]
  : IsUnion<I> extends true
    ? [args?: Record<string, FluentVariable>]
    : string extends keyof ArgsOf<C, I>
      ? [args?: ArgsOf<C, I>]
      : keyof ArgsOf<C, I> extends never
        ? [args?: Record<string, never>]
        : [args: ArgsOf<C, I>];

/**
 * The texts' language right now, switchable in place: a provider re-renders
 * on `set`, and every `t()` called during render reads the new one.
 */
export class L10nState {
  private listeners = new Set<(l10n: L10n) => void>();

  constructor(private value: L10n) {}

  get current(): L10n {
    return this.value;
  }

  set(l10n: L10n): void {
    this.value = l10n;
    for (const listener of this.listeners) listener(l10n);
  }

  subscribe(listener: (l10n: L10n) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/**
 * A message's args are checked exactly; a union of messages (`labels[kind]` of a
 * map) takes any variables, as a union of ids does with `byId`.
 */
type MessageArgs<M> = IsUnion<M> extends true ? [args?: Record<string, FluentVariable>] : ArgsFor<M extends Message<infer V> ? V : never>;

/**
 * `t` of one catalogue:
 *
 * - `t("Import from other apps")`: the id is generated from the text;
 * - `t("Where the { $app } data is", { app })`: args typed from the literal;
 * - `t({ id, msg, context, comment }, args)`: an explicit id, a context for homonyms;
 * - `t(message, args)`: a message defined ahead with `msg`;
 * - `t.byId("import-records", { count })`: the id only (the text lives in the catalogue), `id.attr` for an attribute.
 *
 * Call it directly during render (not at module level, not through an alias):
 * that's how the extractor finds the texts and how a language switch shows.
 */
export interface Translate<C extends string = string> {
  <const S extends string>(text: Literal<S>, ...args: ArgsFor<VarsOf<S>>): string;
  <const S extends string>(descriptor: Descriptor<Literal<S>>, ...args: ArgsFor<VarsOf<S>>): string;
  /** A text that isn't a literal (data) under an explicit id: the catalogue first, the text as the fallback. */
  (descriptor: Descriptor<string> & { readonly id: string }, args?: Record<string, FluentVariable>): string;
  <M extends Message<string>>(message: M, ...args: MessageArgs<M>): string;
  byId<I extends IdOf<C>>(id: ValidId<I>, ...args: ByIdArgs<C, I>): string;
  /** Whether a catalogue has the id (a text named by data that may not exist: show something else then). */
  has<I extends IdOf<C>>(id: ValidId<I>): boolean;
}

type Source = L10n | L10nState | (() => L10n);

const getter = (source: Source): (() => L10n) => (typeof source === "function" ? source : "current" in source ? () => source.current : () => source);

/**
 * `t` over one catalogue, or several (`createTranslator<"ui" | "ui-ids">([ui, uiIds])`):
 * texts from the code go to the first; `t.byId` takes the first that has
 * the id (the first reports it missing when none has).
 */
export function createTranslator<C extends string = string>(sources: Source | readonly Source[]): Translate<C> {
  const all = (Array.isArray(sources) ? sources : [sources]).map(getter);
  const first = all[0];
  if (!first) throw new Error("l10n: createTranslator needs a source");
  const t = (input: string | Descriptor | Message, args?: Record<string, FluentVariable>) => first().formatValue(toMessage(input), args);
  return Object.assign(t, {
    byId: (id: string, args?: Record<string, FluentVariable>) => (all.find((current) => current().knows(id)) ?? first)().formatValue({ id }, args),
    has: (id: string) => all.some((current) => current().knows(id)),
  }) as Translate<C>;
}
