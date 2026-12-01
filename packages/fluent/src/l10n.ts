import { FluentBundle, type FluentFunction, type Message as FluentMessage, FluentResource, type FluentVariable } from "@fluent/bundle";
import { brokenEntries } from "./entries.js";
import { normalizeText } from "./hash.js";
import { LT, type Part, toParts } from "./markup.js";
import { type Message, messageSource } from "./message.js";

export type Args = Record<string, FluentVariable>;

/** A formatted message: its value and attributes. */
export interface Formatted<T = string> {
  value: T;
  attributes: Record<string, string>;
}

export interface L10nOptions {
  /** The language shown. */
  locale: string;
  /** The language of the texts in the code (`sourceLocale` in the layout). */
  sourceLocale: string;
  /** The locale's FTL: its terms and catalogue(s). */
  resources?: readonly string[] | undefined;
  /**
   * Source-language FTL in the fallback bundle (`runtime.fallback`: nothing,
   * the terms, or the whole source catalogue). The code's texts are added to
   * it as they're used.
   */
  fallback?: readonly string[] | undefined;
  /** Functions translations may call besides `NUMBER`/`DATETIME`. */
  functions?: Record<string, FluentFunction> | undefined;
  /** A problem: bad FTL, a missing variable, one id with two texts, an unknown id. */
  onError?: ((where: string, error: unknown) => void) | undefined;
}

/**
 * Texts in one language. Two bundles: the locale's catalogue first, then a
 * fallback in the source language (so English text follows English plural
 * rules) holding what `runtime.fallback` loads plus the code's texts.
 * `useIsolating` is off: bidi marks would reach plain text (logs, terminals, text fields).
 */
/** A formatted text with the guarded `<` (kept out of the markup parser) back. */
const unguard = (text: string) => text.replaceAll(LT, "<");

export class L10n {
  readonly locale: string;
  readonly sourceLocale: string;
  private readonly bundle: FluentBundle;
  private readonly fallback: FluentBundle;
  /** Ids whose code text went into `fallback`, with that text (one id, one text). */
  private readonly texts = new Map<string, string>();
  private readonly onError: (where: string, error: unknown) => void;

  constructor(options: L10nOptions) {
    this.locale = options.locale;
    this.sourceLocale = options.sourceLocale;
    const settings = { useIsolating: false, functions: options.functions ?? {} };
    this.bundle = new FluentBundle(options.locale, settings);
    // The source locale itself: one bundle, the code's texts beside its catalogue and terms.
    this.fallback = options.locale === options.sourceLocale ? this.bundle : new FluentBundle(options.sourceLocale, settings);
    this.onError = options.onError ?? ((where, error) => console.warn(`[l10n] ${where}`, error));
    for (const text of options.resources ?? []) this.add(this.bundle, text, `${options.locale} catalogue`);
    if (this.fallback !== this.bundle) for (const text of options.fallback ?? []) this.add(this.fallback, text, `${options.sourceLocale} fallback`);
  }

  private add(bundle: FluentBundle, text: string, where: string): void {
    const resource = new FluentResource(text);
    const broken = brokenEntries(text, resource);
    if (broken) this.onError(where, new Error(`${broken} broken entr${broken === 1 ? "y" : "ies"} skipped`));
    for (const error of bundle.addResource(resource)) this.onError(where, error);
  }

  /**
   * Whether the locale's catalogue has the message. In the source locale the
   * code's texts share that bundle, so a text the code compiled in doesn't count.
   */
  has(id: string): boolean {
    const [base] = splitId(id);
    return this.bundle.hasMessage(base) && !(this.bundle === this.fallback && this.fromCode.has(base));
  }

  /**
   * Whether either bundle has this text (a text named by data: show it or not):
   * the message's value, or with `id.attr` that attribute.
   */
  knows(id: string): boolean {
    const [base, attribute] = splitId(id);
    const has = (bundle: FluentBundle) => {
      const message = bundle.getMessage(base);
      return message !== undefined && (attribute === undefined ? message.value !== null : attribute in message.attributes);
    };
    return has(this.bundle) || has(this.fallback);
  }

  /** Ids whose code text was compiled into the fallback bundle. */
  private readonly fromCode = new Set<string>();

  /** The message's value (or attribute, `id.attr`). */
  formatValue(message: Message, args?: Args): string {
    const [, attribute] = splitId(message.id);
    // One part alone: the other parts' variables (not given here) can't fail it.
    const formatted = this.formatParts(message, args, attribute ?? null);
    return attribute === undefined ? formatted.value : (formatted.attributes[attribute] ?? message.id);
  }

  /** Value and attributes; with `only`, just that attribute (the value is left empty). */
  format(message: Message, args?: Args, only?: string): Formatted {
    return this.formatParts(message, args, only);
  }

  /**
   * Each part on its own: the translation's, else (missing or failing) the
   * source's, so one broken attribute doesn't take the rest of the message
   * back to the source language.
   */
  private formatParts(message: Message, args: Args | undefined, only: MessagePart | undefined): Formatted {
    const [id] = splitId(message.id);
    if (message.msg !== undefined) this.remember(id, message.msg);
    const translation = this.has(id) ? this.bundle.getMessage(id) : undefined;
    // Compiled only when a part needs it; in the source locale it can be the translation itself, tried once.
    let source: FluentMessage | undefined | null = null;
    const fromSource = () => {
      if (source === null) {
        const found = this.fromSource(id, message.msg);
        source = found === translation ? undefined : found;
      }
      return source;
    };
    if (!translation && !fromSource()) {
      this.onError(`missing ${id}`, new Error(`no message "${id}" in ${this.locale} or ${this.sourceLocale}`));
      return { value: id, attributes: {} };
    }
    const parts = only !== undefined ? [only] : [null, ...new Set([...attributesOf(translation), ...attributesOf(fromSource())])];
    const formatted: Formatted = { value: "", attributes: {} };
    for (const part of parts) {
      const name = part === null ? id : `${id}.${part}`;
      const translated = this.render(this.bundle, translation, part, args, `${this.locale} ${name}`);
      const fallback = translated?.ok ? undefined : this.render(this.fallback, fromSource(), part, args, `${this.sourceLocale} ${name}`);
      // Neither formats cleanly: the translation, the variable's name in place, beats the source.
      const text = translated && (translated.ok || !fallback?.ok) ? translated.text : fallback?.text;
      if (text === undefined) {
        // Asked for by name (`t.byId("id.attr")`) and in neither language: as loud as a missing message.
        if (part !== null && only !== undefined)
          this.onError(`missing ${name}`, new Error(`no attribute "${part}" of "${id}" in ${this.locale} or ${this.sourceLocale}`));
        continue;
      }
      if (part === null) formatted.value = text;
      else formatted.attributes[part] = text;
    }
    return formatted;
  }

  /** One id, one text: the first text is kept, another one reported. */
  private remember(id: string, text: string): void {
    const normal = normalizeText(text);
    const known = this.texts.get(id);
    if (known === undefined) this.texts.set(id, normal);
    else if (known !== normal) this.onError(`code ${id}`, new Error(`one id, two texts:\n${known}\n${text}`));
  }

  /**
   * Value as parts with the given element names (`Localized`); attributes as
   * text. `<` inside string variables can't open an element.
   */
  formatToParts(message: Message, args: Args | undefined, elements: Iterable<string>): Formatted<Part[]> {
    const guarded =
      args && Object.fromEntries(Object.entries(args).map(([name, value]) => [name, typeof value === "string" ? value.replaceAll("<", LT) : value]));
    const formatted = this.format(message, guarded);
    return {
      value: toParts(formatted.value, new Set(elements)),
      attributes: Object.fromEntries(Object.entries(formatted.attributes).map(([name, text]) => [name, unguard(text)])),
    };
  }

  /** The source language: what the fallback bundle has (terms, refined source), else the code's text compiled into it. */
  private fromSource(id: string, text: string | undefined): FluentMessage | undefined {
    if (text !== undefined && !this.fallback.hasMessage(id)) {
      this.add(this.fallback, messageSource(id, this.texts.get(id) ?? text), `${this.sourceLocale} code ${id}`);
      if (this.fallback.hasMessage(id)) this.fromCode.add(id);
    }
    return this.fallback.getMessage(id);
  }

  /** One part of the message, if it has that part; its errors reported as `where`. */
  private render(
    bundle: FluentBundle,
    message: FluentMessage | undefined,
    part: MessagePart,
    args: Args | undefined,
    where: string,
  ): { text: string; ok: boolean } | undefined {
    const pattern = part === null ? message?.value : message?.attributes[part];
    if (!pattern) return undefined;
    const errors: Error[] = [];
    const text = bundle.formatPattern(pattern, args, errors);
    for (const error of errors) this.onError(where, error);
    return { text, ok: !errors.length };
  }
}

/** A part of a message: `null` for its value, else an attribute's name. */
type MessagePart = string | null;

const attributesOf = (message: FluentMessage | undefined) => Object.keys(message?.attributes ?? {});

/** `import-folder-check.title` → `["import-folder-check", "title"]`. */
function splitId(id: string): [string, string | undefined] {
  const dot = id.indexOf(".");
  return dot < 0 ? [id, undefined] : [id.slice(0, dot), id.slice(dot + 1)];
}
