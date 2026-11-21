/**
 * `@jag-k/fluent-kit`: what `l10n.config.ts` imports (`defineConfig`,
 * `code`, `types` and the config's types). The CLI is `l10n` (`cli.ts`);
 * the same work as an API: `@jag-k/fluent-kit/api` (experimental).
 */
export {
  type CatalogueConfig,
  type CatalogueLayout,
  type CheckContext,
  type CheckLevels,
  type CodeSource,
  type CustomOutput,
  type CustomSource,
  code,
  defineConfig,
  type Files,
  type L10nConfig,
  type Layout,
  type Level,
  type ModuleNames,
  type Output,
  type OutputContext,
  type Plugin,
  type PluginProblem,
  type Source,
  type SourceContext,
  type SourceMessage,
  type TypesOutput,
  types,
} from "./config.js";
