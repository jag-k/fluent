import type { Args, ArgsFor, FluentVariable, L10nState, Literal, Part, VarsOf } from "@jag-k/fluent";
import { type L10n, toMessage } from "@jag-k/fluent";
import { type Child, cloneElement, createContext, isValidElement, useContext, useEffect, useState } from "hono/jsx/dom";

/**
 * hono/jsx binding of `@jag-k/fluent` (as `@fluent/react` is React's).
 *
 * - `Localized`: named elements inside a sentence
 *   (`text="Nothing found. <link>Open the connection</link>"`, `elems={{ link: <a href={…} /> }}`):
 *   the text inside comes from the translation, a tag the code doesn't give
 *   stays text. With one child element, the message's attributes
 *   (`.title`, `.aria-label`, `.placeholder`) go onto it and the value
 *   becomes its content.
 * - `L10nProvider`: re-renders its tree when the state switches the language
 *   (no reload); `t()` called during render reads the new texts.
 */
type ArgsProp<V extends string> = ArgsFor<V> extends [args: infer A] ? { args: A } : { args?: Record<string, FluentVariable> | undefined };

export type LocalizedProps<S extends string> = {
  /** The text in the source language (FTL with named tags). */
  text: Literal<S>;
  /** Explicit id; generated from the text + context when absent. */
  id?: string | undefined;
  context?: string | undefined;
  /** The translator's comment; only `l10n extract` reads it. */
  comment?: string | undefined;
  /** An element per tag name in the text. */
  elems?: Record<string, Child> | undefined;
  children?: Child;
} & ArgsProp<VarsOf<S>>;

type Source = L10n | L10nState | (() => L10n);

// By shape, not `instanceof`: an `L10n` from another copy of `@jag-k/fluent` is still one (as `createTranslator` does).
const resolve = (source: Source): (() => L10n) => (typeof source === "function" ? source : "current" in source ? () => source.current : () => source);

/** `Localized` bound to a language source (the app exports it under the name its config gives the extractor). */
export function createLocalized(source: Source) {
  const current = resolve(source);
  return function Localized<const S extends string>(props: LocalizedProps<S>) {
    const { text, id, context, elems = {}, children } = props;
    const message = toMessage(id === undefined ? { msg: text, context } : { id, msg: text, context });
    const { value, attributes } = current().formatToParts(message, props.args as Args | undefined, Object.keys(elems));
    const content = renderParts(value, elems);
    const only = Array.isArray(children) ? (children.length === 1 ? children[0] : undefined) : children;
    return isValidElement(only) ? <>{cloneElement(only, attributes, ...content)}</> : <>{content}</>;
  };
}

/** Parts as hono/jsx children: each element cloned with its parts inside (or its own children when the message gives none). */
export function renderParts(parts: Part[], elems: Record<string, Child>): Child[] {
  return parts.map((part) => {
    if (typeof part === "string") return part;
    const element = elems[part.element];
    if (!isValidElement(element)) return "";
    return part.children.length ? cloneElement(element, {}, ...renderParts(part.children, elems)) : element;
  });
}

const L10nContext = createContext<L10n | undefined>(undefined);

/** Re-renders the tree when `state` switches the language, and gives `useL10n` the current one. */
export function L10nProvider({ state, render }: { state: L10nState; render: () => Child }) {
  const [, setVersion] = useState(0);
  useEffect(() => state.subscribe(() => setVersion((version) => version + 1)), [state]);
  return <L10nContext.Provider value={state.current}>{render()}</L10nContext.Provider>;
}

/** The current language inside `L10nProvider` (a component that reads it re-renders on a switch). */
export const useL10n = (): L10n | undefined => useContext(L10nContext);
