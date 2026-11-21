import type { FluentVariable } from "@fluent/bundle";

/**
 * The variables of an FTL literal, at the type level: `$name` right after
 * `{`, `(` or `,` (blanks between allowed), so `{ $count }`,
 * `{ $count -> … }`, `{ NUMBER($n) }`, `{ FN($a, $b) }`. A `$` in plain
 * text (`Price: $5`, `$name gave`) isn't one. An approximation of FTL
 * (named arguments `case: $x` aren't seen): `l10n extract` parses the real
 * FTL and reports a difference.
 */
/** A letter is a character whose cases differ. */
type IsLetter<C extends string> = Lowercase<C> extends Uppercase<C> ? false : true;
type IsNameChar<C extends string> =
  IsLetter<C> extends true ? true : C extends "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "_" | "-" ? true : false;
type Blank = " " | "\t" | "\n" | "\r";

type Rest<S extends string, Acc extends string> = S extends `${infer C}${infer R}` ? (IsNameChar<C> extends true ? Rest<R, `${Acc}${C}`> : Acc) : Acc;
type Name<S extends string> = S extends `${infer C}${infer R}` ? (IsLetter<C> extends true ? Rest<R, C> : never) : never;
type TrimEnd<S extends string> = S extends `${infer X}${Blank}` ? TrimEnd<X> : S;
type Opens<S extends string> = TrimEnd<S> extends `${string}${"{" | "(" | ","}` ? true : false;

/** `"Where the { $app } data is"` → `"app"`; no variables → `never`; a non-literal `string` → `string`. */
export type VarsOf<S extends string, Acc extends string = never> = string extends S
  ? string
  : S extends `${infer Before}$${infer After}`
    ? VarsOf<After, Opens<Before> extends true ? Acc | Name<After> : Acc>
    : Acc;

/** The rest parameter of a call: no variables → no args; known variables → exactly them; unknown → any. */
export type ArgsFor<V extends string> = [V] extends [never]
  ? [args?: Record<string, never>]
  : string extends V
    ? [args?: Record<string, FluentVariable>]
    : [args: { [K in V]: FluentVariable }];

/**
 * A Fluent id's syntax at the type level: an ASCII letter, then ASCII
 * letters, digits, `_`, `-`; a dot names an attribute (same rules). Any
 * case (`title__byURL` is fine: the library imposes no style). A part only
 * known at run time (`${string}` in a template id) passes here; `l10n check`
 * and the run time see the real value.
 */
type In<Set extends string, C extends string> = Set extends `${string}${C}${string}` ? true : false;
type IsIdLetter<C extends string> = C extends "" ? false : In<"abcdefghijklmnopqrstuvwxyz", Lowercase<C>>;
type IsIdChar<C extends string> = IsIdLetter<C> extends true ? true : C extends "" ? false : In<"0123456789_-", C>;
type IdTail<S extends string> = string extends S
  ? true
  : S extends `${infer C}${infer R}`
    ? string extends C
      ? true
      : IsIdChar<C> extends true
        ? IdTail<R>
        : false
    : true;
type IdName<S extends string> = S extends `${infer C}${infer R}` ? (string extends C ? true : IsIdLetter<C> extends true ? IdTail<R> : false) : false;
type IsValidId<S extends string> = S extends `${infer M}.${infer A}` ? (IdName<M> extends true ? IdName<A> : false) : IdName<S>;

/** `S` when it's a valid Fluent id (each member of a union checked), else a readable error. */
export type ValidId<S extends string> = S extends string
  ? IsValidId<S> extends true
    ? S
    : `invalid id "${S}": an ASCII letter, then letters, digits, _ or - (a dot names an attribute)`
  : never;

/** A literal type, never the wide `string` (a text built at run time would be a dynamic id). */
export type Literal<S extends string> = string extends S ? never : S;
