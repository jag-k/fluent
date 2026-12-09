/**
 * `@jag-k/fluent-kit/api`: the CLI's work as an API, what the bundler plugins
 * are built on (experimental: it may change in any release until a real
 * integration settles it).
 *
 * ```ts
 * const project = await createProject({ cwd, config: "l10n.config.ts" });
 * const { problems, changed } = await project.extract(); // `l10n extract`
 * const issues = await project.check();                  // `l10n check`
 * const { catalogue } = project.loadCatalogue("app", "ru"); // what a page loads
 * await project.close();                                 // stops the TypeScript service
 * ```
 */
import { type ExtractOptions, Project } from "./project.js";

export interface ProjectOptions extends ExtractOptions {
  /** Where the config is looked for, and what `config` is relative to (default: the working directory). */
  cwd?: string | undefined;
  /** The config file (default: the first of `l10n.config.{ts,mts,js,mjs}` in `cwd`). */
  config?: string | undefined;
}

/** The project of a config: throws `ConfigError` when none is found or it can't be read. */
export function createProject(options: ProjectOptions = {}): Promise<Project> {
  const { cwd = process.cwd(), config, ...extract } = options;
  return Project.load(cwd, extract, config);
}

export { codeHash, type Extracted, type SourceOptions, updateSource } from "./catalogue.js";
export { type CatalogueTexts, checkCatalogue, stampTranslation } from "./check.js";
export { isCodeSource, resolveConfig } from "./config.js";
export { catalogueTypes } from "./generate.js";
export { CONFIG_NAMES, ConfigError, configsIn, type ExtractOptions, findConfig, Project, StampError } from "./project.js";
export { type Found, type Problem, scanFile } from "./scan.js";
export { classify, TypeOracle, type VarType } from "./types.js";
