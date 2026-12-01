/**
 * Types of the bundler plugin's modules: add `"@jag-k/fluent-kit/client"` to
 * `compilerOptions.types` (or `/// <reference types="@jag-k/fluent-kit/client" />`).
 */
declare module "virtual:fluent/*" {
  import type { LoadedCatalogue } from "@jag-k/fluent";

  /** The catalogue's source locale. */
  export const sourceLocale: string;
  /** Every locale the catalogue has. */
  export const locales: readonly string[];
  /** The catalogue's locale for a requested one: itself, else without its last subtags (`ru-RU` → `ru`), else the source locale. */
  export function localeFor(locale: string): string;
  /** A locale's catalogue, as `l10nFrom` takes it (`localeFor`: `ru-RU` gets `ru`, an unknown locale the source locale's). */
  export function loadCatalogue(locale: string): Promise<LoadedCatalogue>;
  /** Each locale's lazily imported module. */
  const loaders: Readonly<Record<string, () => Promise<{ default: LoadedCatalogue }>>>;
  export default loaders;
}
