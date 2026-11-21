/**
 * `@jag-k/fluent`: Fluent with the source text in the code
 * Framework-agnostic: bindings (hono/jsx: `@jag-k/fluent-hono`) map
 * `formatToParts` to their elements. Where the catalogues are:
 * `@jag-k/fluent/layout`.
 */
export type { FluentDateTime, FluentNumber, FluentVariable } from "@fluent/bundle";
export { brokenEntries, termNames, withoutEntries } from "./entries.js";
export { messageId, normalizeText, shortHash } from "./hash.js";
export { date, FluentList, intlFunctions, list, number } from "./intl.js";
export { type Args, type Formatted, L10n, type L10nOptions } from "./l10n.js";
export { fetchCatalogue, INLINE_GLOBAL, inlined, inlineScript, type LoadedCatalogue, l10nFrom } from "./load.js";
export { type Part, toParts } from "./markup.js";
export { type Descriptor, type Message, messageSource, msg, toMessage, type WithAttributes, withAttributes } from "./message.js";
export { createTranslator, L10nState, type Translate } from "./translator.js";

/**
 * Every catalogue's ids with their variables' types, filled by the `.d.ts`
 * `l10n extract` generates (`declare module "@jag-k/fluent" { interface Catalogues { ui: { "import-records": { count: number } } } }`),
 * so `t.byId` is typed. A catalogue not declared takes any id. Declared here,
 * not re-exported: an augmentation only merges with the module that declares it.
 */
// biome-ignore lint/suspicious/noEmptyInterface: filled by declaration merging from the generated .d.ts
export interface Catalogues {}
export type { ArgsFor, Literal, ValidId, VarsOf } from "./vars.js";
