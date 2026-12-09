import type { CatalogueLayout, Layout } from "@jag-k/fluent/layout";
import { runtimeOf } from "@jag-k/fluent/layout";

/**
 * `l10n.config.ts`: a layout (`@jag-k/fluent/layout`, what the run time
 * reads) plus what the tooling does with it: which source files it writes and
 * from what (`generate`), what's derived from a catalogue (`outputs`), the
 * checks' levels and project rules. Light on purpose: the sources' work is
 * done by the CLI.
 */

export type { CatalogueLayout, Files, Layout } from "@jag-k/fluent/layout";

/** A check's level: `off`, a warning, or an error that fails `l10n check`. */
export type Level = "off" | "warn" | "error";

/** Names of a module's exports that are `t`, `msg` and `Localized` (as the app re-exports them). */
export interface ModuleNames {
  t?: string[] | undefined;
  msg?: string[] | undefined;
  Localized?: string[] | undefined;
}

/** Texts in the code: the calls of `t`/`msg`/`Localized` imported from `modules`, in the files of `include`. */
export interface CodeSource {
  kind: "code";
  include: readonly string[];
  exclude?: readonly string[] | undefined;
  modules: Record<string, ModuleNames>;
  /** The project TypeScript types the variables with (default `tsconfig.json`). */
  tsconfig?: string | undefined;
  /** Text that may stay hardcoded in the markup (names: a brand, a service), exactly as written (`check.hardcoded`). */
  allow?: readonly string[] | undefined;
}

/** One message a source gives, in the source locale. */
export interface SourceMessage {
  id: string;
  /** The text (FTL syntax: `{ $x }`, selectors); none when only attributes. */
  value?: string | undefined;
  attributes?: Record<string, string> | undefined;
  /** A note for the translator (`# …` over the message). */
  comment?: string | undefined;
  /** Where it comes from: a file, and a line or a path inside it (`["settings", "region", "label"]`). */
  origin: { file: string; line?: number | undefined; path?: readonly string[] | undefined };
}

export interface SourceContext {
  /** The config's folder. */
  root: string;
  sourceLocale: string;
  /** A problem that doesn't stop the source (shown with the others); throw when nothing can be read. */
  report(problem: { level: "error" | "warn"; where: string; message: string }): void;
}

/** Texts from anything else (a manifest, schemas): what the tool writes into a generated file. */
export interface CustomSource {
  kind: string;
  read(context: SourceContext): Promise<readonly SourceMessage[]> | readonly SourceMessage[];
}

export type Source = CodeSource | CustomSource;

/** The `.d.ts` that types `t.byId` (`declare module "@jag-k/fluent" { interface Catalogues … }`): a build output. */
export interface TypesOutput {
  kind: "types";
  file: string;
}

export interface OutputContext {
  root: string;
  catalogue: string;
  /** The source locale's files of the catalogue, as written now. */
  source: ReadonlyArray<{ path: string; text: string }>;
}

/** A file derived from a catalogue (a registry of its ids…). */
export interface CustomOutput {
  kind: string;
  file: string;
  render(context: OutputContext): Promise<string> | string;
}

export type Output = TypesOutput | CustomOutput;

/** A problem a plugin's check reports. */
export interface PluginProblem {
  level: "error" | "warn";
  where: string;
  message: string;
}

export interface CheckContext {
  root: string;
  sourceLocale: string;
  catalogues: ReadonlyArray<{
    name: string;
    sourceLocale: string;
    /** Every locale's files (the source locale's included), with their messages as the parser reads them. */
    files: Readonly<
      Record<string, ReadonlyArray<{ path: string; text: string; messages: ReadonlyArray<{ id: string; attributes: readonly string[]; line: number }> }>>
    >;
  }>;
  /** Ids the code defines or asks for, with where (`file:line`). */
  code: ReadonlyArray<{ id: string; where: string }>;
}

/** Project-wide rules on top of the built-in checks (an id style…). */
export interface Plugin {
  name: string;
  check?(context: CheckContext): Promise<readonly PluginProblem[]> | readonly PluginProblem[];
}

export interface CatalogueConfig<L extends string = string> extends CatalogueLayout<L> {
  /**
   * A file of the source locale → what fills it; the file belongs to them whole (a message written there by hand is
   * an error). A file filled by `code()` sources only is added to `fromCode` by `defineConfig`.
   */
  generate?: Readonly<Record<string, readonly Source[]>> | undefined;
  outputs?: readonly Output[] | undefined;
  /** Overrides the project's unused-message check for this catalogue. */
  check?: Pick<CheckLevels, "unused"> | undefined;
}

export interface CheckLevels {
  /** CLI warning output (default: "verbose"). */
  output?: "summary" | "verbose" | undefined;
  /** A locale lacks a message. */
  missing?: Level | undefined;
  /** A locale lacks a message whose source needs more than the code's text (terms, a refinement). */
  fallback?: Level | undefined;
  /** `# l10n-todo` left in the source catalogue. */
  todo?: Level | undefined;
  /** A translation made from an older source text. */
  stale?: Level | undefined;
  /** An id the code asks for (`t.byId`/`t.has`) that no source has, or one that isn't a literal (a union of them). */
  source?: Level | undefined;
  /** A hand-written message of the source nothing uses (no code names it, no message refers to it). */
  unused?: Level | undefined;
  /** Text in the markup not through `t` (JSX text, `title`/`aria-label`/`placeholder`…), but what `code({ allow })` lists. */
  hardcoded?: Level | undefined;
}

export interface L10nConfig<L extends string = string> extends Layout<L, CatalogueConfig<L>> {
  check?: CheckLevels | undefined;
  /**
   * What `@used` lists: each place as `file:line` (`"line"`, the default), each file once (`"file"`: moving code then
   * changes no catalogue, so branches merge without conflicts on these lines), or nothing (`"none"`: no `@used`).
   */
  used?: "line" | "file" | "none" | undefined;
  plugins?: readonly Plugin[] | undefined;
}

/** Texts in the code. */
export const code = (options: Omit<CodeSource, "kind">): CodeSource => ({ kind: "code", ...options });

/** The `.d.ts` for `t.byId`. */
export const types = (file: string): TypesOutput => ({ kind: "types", file });

export const isCodeSource = (source: Source): source is CodeSource => source.kind === "code" && !("read" in source);

/**
 * The config, its locales inferred (`locale` in `files` is `"en" | "ru"`).
 * The files only `code()` fills join the catalogue's `fromCode`, so the run
 * time reading this config (it is a layout) leaves them out of the fallback.
 */
export function defineConfig<const L extends string>(config: L10nConfig<L> & { sourceLocale: NoInfer<L> }): L10nConfig {
  const catalogues = Object.fromEntries(
    Object.entries(config.catalogues).map(([name, catalogue]) => {
      const generated = Object.entries(catalogue.generate ?? {})
        .filter(([, sources]) => sources.length > 0 && sources.every(isCodeSource))
        .map(([path]) => path);
      const fromCode = [...new Set([...(catalogue.fromCode ?? []), ...generated])];
      return [name, fromCode.length ? { ...catalogue, fromCode } : catalogue];
    }),
  );
  return { ...config, catalogues } as unknown as L10nConfig;
}

/** Defaults filled in. */
export function resolveConfig(config: L10nConfig) {
  return {
    ...config,
    check: {
      output: config.check?.output ?? "verbose",
      missing: config.check?.missing ?? "error",
      fallback: config.check?.fallback ?? "warn",
      todo: config.check?.todo ?? "warn",
      stale: config.check?.stale ?? "error",
      source: config.check?.source ?? "error",
      unused: config.check?.unused ?? "warn",
      hardcoded: config.check?.hardcoded ?? "warn",
    } satisfies Required<{ [Key in keyof CheckLevels]: NonNullable<CheckLevels[Key]> }>,
    used: config.used ?? "line",
    runtime: runtimeOf(config),
    plugins: config.plugins ?? [],
  };
}
