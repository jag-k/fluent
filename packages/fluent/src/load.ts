import { intlFunctions } from "./intl.js";
import { L10n, type L10nOptions } from "./l10n.js";

/**
 * One catalogue as a page gets it: inlined into the HTML by the server
 * (`globalThis.__l10n[name]`, no flash of the source language), or fetched
 * from `url` when switching languages. The server builds it from the layout
 * (`resourcesFor`): `resources` = the locale's terms and catalogue,
 * `fallback` = what `runtime.fallback` loads in the source language.
 */
export interface LoadedCatalogue {
  locale: string;
  sourceLocale: string;
  resources: string[];
  fallback: string[];
  /** Extra functions turned on in the layout (`RELATIVE`). */
  functions: string[];
  /** Where another locale of this catalogue is fetched: `{locale}`, `{catalogue}`. */
  url: string;
}

export const INLINE_GLOBAL = "__l10n";

/** The catalogue the server inlined into the page, if any. */
export function inlined(name: string): LoadedCatalogue | undefined {
  const all = (globalThis as Record<string, unknown>)[INLINE_GLOBAL] as Record<string, LoadedCatalogue> | undefined;
  return all?.[name];
}

/** The strings of a list (anything else: none). */
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

/**
 * The catalogue in what a server sent or inlined, else `undefined`. Lists it
 * lacks are empty, so an older or trimmed payload still loads.
 */
export function catalogueOf(data: unknown): LoadedCatalogue | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const record = data as Record<string, unknown>;
  if (typeof record.locale !== "string" || typeof record.sourceLocale !== "string") return undefined;
  return {
    locale: record.locale,
    sourceLocale: record.sourceLocale,
    resources: strings(record.resources),
    fallback: strings(record.fallback),
    functions: strings(record.functions),
    url: typeof record.url === "string" ? record.url : "",
  };
}

/**
 * An `L10n` from a loaded catalogue. No catalogue, or something that isn't
 * one (reported): the code's texts in `sourceLocale`, so the page still shows.
 */
export function l10nFrom(loaded: LoadedCatalogue | undefined, defaults: { sourceLocale: string; onError?: L10nOptions["onError"] }): L10n {
  const catalogue = loaded === undefined ? undefined : catalogueOf(loaded);
  if (!catalogue) {
    if (loaded !== undefined)
      (defaults.onError ?? ((where, error) => console.warn(`[l10n] ${where}`, error)))("catalogue", new Error("not a catalogue, showing the code's texts"));
    return new L10n({ locale: defaults.sourceLocale, sourceLocale: defaults.sourceLocale, onError: defaults.onError });
  }
  const functions = Object.fromEntries(catalogue.functions.flatMap((name) => (intlFunctions[name] ? [[name, intlFunctions[name]]] : [])));
  return new L10n({
    locale: catalogue.locale,
    sourceLocale: catalogue.sourceLocale,
    resources: catalogue.resources,
    fallback: catalogue.fallback,
    functions,
    onError: defaults.onError,
  });
}

/** Fetches a catalogue in another locale (switching in place); rejects with what's wrong when the response isn't one. */
export async function fetchCatalogue(url: string, catalogue: string, locale: string): Promise<LoadedCatalogue> {
  const response = await fetch(url.replaceAll("{locale}", encodeURIComponent(locale)).replaceAll("{catalogue}", encodeURIComponent(catalogue)));
  if (!response.ok) throw new Error(`l10n: ${catalogue}/${locale}: HTTP ${response.status}`);
  const loaded = catalogueOf(await response.json());
  if (!loaded) throw new Error(`l10n: ${catalogue}/${locale}: the response isn't a catalogue (no locale and sourceLocale)`);
  return loaded;
}

/** The inline `<script>` the server puts into a page (JSON safe inside `<script>`). */
export function inlineScript(catalogues: Record<string, LoadedCatalogue>): string {
  const json = JSON.stringify(catalogues).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
  return `<script>globalThis.${INLINE_GLOBAL}=${json}</script>`;
}
