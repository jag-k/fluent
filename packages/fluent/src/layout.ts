import { negotiateLanguages } from "@fluent/langneg";

/**
 * `@jag-k/fluent/layout`: where the catalogues are. A catalogue is one bundle
 * at run time: its files per locale (`files`), FTL it uses but doesn't own
 * (`external`), the source files only the code fills (`fromCode`). The run
 * time reads a layout (a server builds a page's catalogues from it); the
 * tooling's config (`@jag-k/fluent-kit`) extends it with what the CLI writes
 * and checks.
 */

/**
 * Where a catalogue's files are, per locale: a function (`(l) =>
 * \`src/locales/${l}/ui/*.ftl\``) or each locale's path(s) (`{ en:
 * "locales/en.ftl", ru: ["locales/ru/*.ftl"] }`). Paths are relative to the
 * layout's folder, globs allowed; a path that isn't there (`@scope/pkg/x.ftl`)
 * is looked up as a package's file.
 */
export type Files<L extends string = string> = ((locale: L) => string | readonly string[]) | Partial<Record<L, string | readonly string[]>>;

export interface CatalogueLayout<L extends string = string> {
  files: Files<L>;
  /** FTL the catalogue uses but doesn't own (a shared glossary): loaded, never written or translated here. */
  external?: readonly Files<L>[] | undefined;
  /** Files of the source locale only the code fills (their source text is in the code: the run time's fallback leaves them out). */
  fromCode?: readonly string[] | undefined;
  /** Overrides the layout's (a part written in another language). */
  sourceLocale?: L | undefined;
  /** Overrides the layout's `locales`. */
  locales?: readonly L[] | undefined;
}

export interface Layout<L extends string = string, C extends CatalogueLayout<L> = CatalogueLayout<L>> {
  /** The language of the texts in the code (not necessarily English). */
  sourceLocale: L;
  /** Every locale, the source included. */
  locales: readonly L[];
  /** By name (`ui`, `stream`, a plugin's id): the name types `createTranslator<"ui">` and the run time's URL. */
  catalogues: Readonly<Record<string, C>>;
  runtime?:
    | {
        /** Where a client fetches a catalogue (`LoadedCatalogue`) when switching languages: `{locale}`, `{catalogue}`. */
        url?: string | undefined;
        /** Extra functions translations may call (`RELATIVE`), by name. */
        functions?: readonly string[] | undefined;
      }
    | undefined;
}

/** The layout, its locales inferred (`locale` in `files` is `"en" | "ru"`). */
export const defineLayout = <const L extends string>(layout: Layout<L> & { sourceLocale: NoInfer<L> }): Layout => layout as unknown as Layout;

/** The run time's settings, defaults filled in. */
export function runtimeOf(layout: Layout): { url: string; functions: string[] } {
  return { url: layout.runtime?.url ?? "/l10n/{locale}/{catalogue}.json", functions: [...(layout.runtime?.functions ?? [])] };
}

/** A `files` value's paths or globs in a locale (none: the locale has no files). */
export function pathsOf(files: Files, locale: string): string[] {
  const value = typeof files === "function" ? files(locale) : files[locale];
  // `./locales/en.ftl` (as a manifest writes it) is `locales/en.ftl`.
  return (value === undefined ? [] : typeof value === "string" ? [value] : [...value]).map((path) => path.replace(/^\.\//, ""));
}

/** Whether a path is a glob (several files). */
export const isGlob = (path: string): boolean => /[*?[{]/.test(path);

export function catalogueOf<C extends CatalogueLayout>(layout: Layout<string, C>, name: string): C {
  const catalogue = layout.catalogues[name];
  if (!catalogue) throw new Error(`l10n: no catalogue "${name}" in the layout`);
  return catalogue;
}

export const sourceLocaleOf = (layout: Layout, name: string): string => catalogueOf(layout, name).sourceLocale ?? layout.sourceLocale;
export const localesOf = (layout: Layout, name: string): readonly string[] => catalogueOf(layout, name).locales ?? layout.locales;

/**
 * Which paths/globs a locale loads for one catalogue (the caller expands the
 * globs): `resources` = its external files and its own; `fallback` = what
 * the source-language bundle gets besides the code's texts: the source
 * locale's external and own files, except `skip` — the files only the code
 * fills (the code carries their text).
 */
export function resourcesFor(layout: Layout, name: string, locale: string): { resources: string[]; fallback: string[]; skip: string[] } {
  const catalogue = catalogueOf(layout, name);
  const source = sourceLocaleOf(layout, name);
  const files = (lng: string) => [...(catalogue.external ?? []).flatMap((external) => pathsOf(external, lng)), ...pathsOf(catalogue.files, lng)];
  return { resources: files(locale), fallback: locale === source ? [] : files(source), skip: [...(catalogue.fromCode ?? [])] };
}

/** The locale to show: the first requested one the catalogue has, else `fallback`. */
export function negotiate(requested: readonly string[], available: readonly string[], fallback: string): string {
  return negotiateLanguages(requested.filter(Boolean), available, { strategy: "lookup", defaultLocale: fallback })[0] ?? fallback;
}
