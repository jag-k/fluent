import { t } from "./cli-l10n.js";
import { existsSync, mkdirSync, readFileSync, realpathSync, watch, writeFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { type LoadedCatalogue, normalizeText, withAttributes } from "@jag-k/fluent";
import { isGlob, pathsOf, resourcesFor, sourceLocaleOf } from "@jag-k/fluent/layout";
import {
  type CatalogueConfig,
  type CodeSource,
  type CustomSource,
  type Files,
  isCodeSource,
  type L10nConfig,
  resolveConfig,
  type SourceMessage,
} from "./config.js";
import { codeMessage, type Extracted, placeOf, syntacticVars, updateSource } from "./catalogue.js";
import { type CatalogueFile, checkCatalogue } from "./check.js";
import { globFiles, matchGlob, relativePath, resolveFrom, slashed } from "./files.js";
import { ftl, lineAt, parse } from "./ftl.js";
import { catalogueTypes } from "./generate.js";
import { logCaught } from "./log.js";
import { planPrune } from "./prune.js";
import { type Found, type Problem, type ScanResult, scanFile } from "./scan.js";
import { planStamps, syncTranslation, translationSources } from "./translations.js";
import { classify, TypeOracle, type VarType } from "./types.js";
import { checkUses, idsOfType, type ResolvedUse, type SourceCatalogue } from "./uses.js";

const read = (path: string): string | undefined => (existsSync(path) ? readFileSync(path, "utf8") : undefined);

/** Writes only when the content changed; returns whether it did. */
function writeIfChanged(path: string, text: string): boolean {
  if (read(path) === text) return false;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return true;
}

export interface ExtractOptions {
  /** Ask TypeScript for variable types (default on; off = syntactic hints only). */
  types?: boolean | undefined;
  /**
   * Keep a file's variable types while its text is unchanged (`--watch`'s
   * default): a save re-types only the saved file. Off (`--full`): every file
   * is typed again on every run, for when a type changed through a dependency
   * or the TS API's incremental state misleads.
   */
  incremental?: boolean | undefined;
}

/** One `code()` source: which catalogue and generated file it fills (`key` names its scan cache). */
interface CodeUnit {
  key: string;
  catalogue: string;
  target: string;
  source: CodeSource;
}

/** A catalogue as the tool works with it. */
interface Catalogue {
  name: string;
  config: CatalogueConfig;
  sourceLocale: string;
  locales: readonly string[];
  /** Generated files of the source locale, in config order. */
  generated: Array<{ path: string; codes: CodeUnit[]; custom: CustomSource[] }>;
}

/** A `code()` include as a glob: a folder means its TS/JS files. */
const codePattern = (include: string): string =>
  /\.[cm]?[jt]sx?$/.test(include) || include.includes("*") ? include : `${include.replace(/\/$/, "")}/**/*.{ts,tsx,js,jsx}`;

/** The names a config is found by in a folder, in priority order. */
export const CONFIG_NAMES = ["l10n.config.ts", "l10n.config.mts", "l10n.config.js", "l10n.config.mjs"] as const;

/** A config that can't be found or read: the CLI prints the message alone, no stack. */
export class ConfigError extends Error {
  override name = "ConfigError";
}

export class StampError extends Error {
  override name = "StampError";
}

/** The configs of `CONFIG_NAMES` present in `cwd`, in priority order. */
export const configsIn = (cwd: string): string[] => CONFIG_NAMES.map((name) => resolve(cwd, name)).filter((path) => existsSync(path));

/** The config's absolute path: `explicit` (relative to `cwd`), else the first of `CONFIG_NAMES` in `cwd` (the others are ignored: `configsIn` lists them). */
export function findConfig(cwd: string, explicit?: string): string {
  if (explicit !== undefined) {
    const path = resolve(cwd, explicit);
    if (!existsSync(path)) throw new ConfigError(t({ id: "cli-config-not-found", msg: "config not found: { $path }" }, { path }));
    return path;
  }
  const [first] = configsIn(cwd);
  if (!first)
    throw new ConfigError(
      t({ id: "cli-config-missing", msg: "no config in { $cwd }: create { $names } or pass --config <path>" }, { cwd, names: CONFIG_NAMES.join(", ") }),
    );
  return first;
}

/** A config with paths relative to its folder. */
export class Project {
  readonly config: ReturnType<typeof resolveConfig>;
  readonly catalogues: Catalogue[];
  private oracles = new Map<string, Promise<TypeOracle | undefined>>();
  /** Per file: the types of the values its calls pass, for the text they were asked on (`incremental`). */
  private typeCache = new Map<string, { code: string; spans: string; printed: Array<string | undefined> }>();
  /** Per code source and file: what it found last time (watch reuses unchanged files). */
  private cache = new Map<string, ScanResult & { code: string }>();

  constructor(
    config: L10nConfig,
    readonly root: string,
    private readonly options: ExtractOptions = {},
  ) {
    this.config = resolveConfig(config);
    this.catalogues = Object.entries(config.catalogues).map(([name, catalogue]) => ({
      name,
      config: catalogue,
      sourceLocale: catalogue.sourceLocale ?? config.sourceLocale,
      locales: catalogue.locales ?? config.locales,
      generated: Object.entries(catalogue.generate ?? {}).map(([path, sources]) => ({
        path,
        codes: sources.filter(isCodeSource).map((source, index) => ({ key: `${name}:${path}:${index}`, catalogue: name, target: path, source })),
        custom: sources.filter((source): source is CustomSource => !isCodeSource(source)),
      })),
    }));
  }

  /**
   * The project of a config: `config` (a path, relative to `cwd`) or the one
   * `l10n.config.{ts,mts,js,mjs}` in `cwd`. Paths in the config are relative
   * to its folder, which becomes the project's root.
   */
  static async load(cwd: string, options: ExtractOptions = {}, config?: string): Promise<Project> {
    const path = findConfig(cwd, config);
    let module: { default?: unknown };
    try {
      module = (await import(path)) as { default?: unknown };
    } catch (error) {
      throw new ConfigError(
        t({ id: "cli-config-load", msg: "cannot load { $path }: { $detail }" }, { path, detail: error instanceof Error ? error.message : String(error) }),
        { cause: error },
      );
    }
    const value = module.default;
    if (!value || typeof value !== "object" || typeof (value as L10nConfig).sourceLocale !== "string" || !(value as L10nConfig).catalogues)
      throw new ConfigError(
        t(
          { id: "cli-config-default", msg: '{ $path }: the default export must be a config (defineConfig({ "{" } sourceLocale, locales, catalogues { "}" }))' },
          { path },
        ),
      );
    return new Project(value as L10nConfig, dirname(path), options);
  }

  private get codeUnits(): CodeUnit[] {
    return this.catalogues.flatMap((catalogue) => catalogue.generated.flatMap((file) => file.codes));
  }

  private oracle(source: CodeSource): Promise<TypeOracle | undefined> {
    if (this.options.types === false) return Promise.resolve(undefined);
    const tsconfig = source.tsconfig ?? "tsconfig.json";
    let oracle = this.oracles.get(tsconfig);
    if (!oracle) {
      oracle = TypeOracle.open(this.root, tsconfig, source.tsconfig !== undefined);
      this.oracles.set(tsconfig, oracle);
    }
    return oracle;
  }

  /** The code files of a source (tests and declarations skipped). */
  codeFiles(source: CodeSource): string[] {
    const out = new Set<string>();
    const excluded = source.exclude ?? [];
    for (const include of source.include) {
      for (const path of globFiles(codePattern(include), this.root)) {
        if (/\.(test|d)\.[cm]?[jt]sx?$/.test(path) || path.split("/").includes("node_modules")) continue;
        if (excluded.some((glob) => matchGlob(glob, path))) continue;
        out.add(resolve(this.root, path));
      }
    }
    // The order is the catalogue's too: by the same separator everywhere.
    return [...out].toSorted((a, b) => (slashed(a) < slashed(b) ? -1 : 1));
  }

  /**
   * A path relative to the root, `/`-separated, or `undefined` outside it. A bundler may give the real path of a file
   * under a symlinked root (macOS: `/var` → `/private/var`), so the root's real path counts too.
   */
  private inRoot(path: string): string | undefined {
    for (const base of [this.root, this.realRoot]) {
      const rel = relativePath(base, path);
      if (!rel.startsWith("../") && rel !== ".." && !isAbsolute(rel)) return rel;
    }
    return undefined;
  }

  private get realRoot(): string {
    this.cachedRealRoot ??= realpathSync(this.root);
    return this.cachedRealRoot;
  }
  private cachedRealRoot: string | undefined;

  /** Whether a file (absolute) is one a `code()` source scans: what a bundler plugin hands to extraction. */
  isCodeFile(path: string): boolean {
    const rel = this.inRoot(path);
    if (rel === undefined || !/\.[cm]?[jt]sx?$/.test(rel) || /\.(test|d)\.[cm]?[jt]sx?$/.test(rel)) return false;
    if (rel.split("/").includes("node_modules")) return false;
    return this.codeUnits.some(({ source }) => {
      if ((source.exclude ?? []).some((glob) => matchGlob(glob, rel))) return false;
      return source.include.some((include) => matchGlob(codePattern(include), rel));
    });
  }

  /**
   * The problems of one file's calls (texts that aren't literals, `t` at module level or aliased,
   * parse errors), from its code as given: what a bundler shows at the file. Catalogue-wide
   * problems (missing translations…) come from `check`.
   */
  problemsIn(path: string, code: string): Problem[] {
    const rel = this.inRoot(path);
    if (rel === undefined || !this.isCodeFile(path)) return [];
    const seen = new Set<string>();
    return this.codeUnits
      .filter(
        ({ source }) => !(source.exclude ?? []).some((glob) => matchGlob(glob, rel)) && source.include.some((include) => matchGlob(codePattern(include), rel)),
      )
      .flatMap(({ source }) => scanFile(path, code, this.root, source.modules).problems)
      .filter((problem) => {
        const key = `${problem.where}\0${problem.message}`;
        return !seen.has(key) && Boolean(seen.add(key));
      });
  }

  /** Whether a file (absolute) is one the tool writes (a generated catalogue file, an output). */
  isWritten(path: string): boolean {
    const rel = this.inRoot(path);
    return (
      rel !== undefined &&
      this.catalogues.some(
        (catalogue) =>
          catalogue.generated.some((file) => resolve(this.root, file.path) === resolve(this.root, rel)) ||
          (catalogue.config.outputs ?? []).some((output) => resolve(this.root, output.file) === resolve(this.root, rel)),
      )
    );
  }

  /** The files one pattern of the config names (a glob expanded and sorted; a path, or a package's file). */
  private patternFiles(pattern: string): Array<CatalogueFile & { absolute: string }> {
    if (!isGlob(pattern)) {
      const absolute = this.file(pattern);
      const text = read(absolute);
      return text === undefined ? [] : [{ path: pattern, text, absolute }];
    }
    return globFiles(pattern, this.root).map((path) => {
      const absolute = resolve(this.root, path);
      return { path, text: readFileSync(absolute, "utf8"), absolute };
    });
  }

  /** The files a `files` value names in a locale (globs expanded; sorted, the first wins on a duplicate id). */
  filesOf(files: Files, locale: string): CatalogueFile[] {
    const out = new Map<string, CatalogueFile>();
    for (const pattern of pathsOf(files, locale))
      for (const file of this.patternFiles(pattern)) if (!out.has(file.path)) out.set(file.path, { path: file.path, text: file.text });
    return [...out.values()];
  }

  /**
   * One catalogue in a locale as a page loads it (`LoadedCatalogue`: its
   * FTL, the source-language fallback without the files only the code
   * fills), and the files it was read from (absolute: what to watch).
   */
  loadCatalogue(name: string, locale: string): { catalogue: LoadedCatalogue; files: string[] } {
    const refs = resourcesFor(this.config, name, locale);
    const files = new Set<string>();
    const texts = (patterns: string[], skip: readonly string[] = []) =>
      patterns.flatMap((pattern) =>
        this.patternFiles(pattern)
          .filter((file) => !skip.some((item) => resolve(this.root, item) === file.absolute))
          .map((file) => {
            files.add(file.absolute);
            return file.text;
          }),
      );
    const catalogue: LoadedCatalogue = {
      locale,
      sourceLocale: sourceLocaleOf(this.config, name),
      resources: texts(refs.resources),
      fallback: texts(refs.fallback, refs.skip),
      functions: this.config.runtime.functions,
      url: this.config.runtime.url,
    };
    return { catalogue, files: [...files] };
  }

  /** A catalogue's own files in a locale. */
  catalogueFiles(catalogue: Catalogue, locale: string): CatalogueFile[] {
    return this.filesOf(catalogue.config.files, locale);
  }

  /** Its external files in a locale, joined (terms and messages it may refer to). */
  private externalText(catalogue: Catalogue, locale: string): string {
    return (catalogue.config.external ?? [])
      .flatMap((external) => this.filesOf(external, locale))
      .map((file) => file.text)
      .join("\n");
  }

  private isGenerated(catalogue: Catalogue, path: string): boolean {
    return catalogue.generated.some((file) => resolve(this.root, file.path) === resolve(this.root, path));
  }

  /** One file scanned with a code source's names (kept while its text is unchanged). */
  private scanned(unit: CodeUnit, path: string): ScanResult & { code: string } {
    const code = readFileSync(path, "utf8");
    const key = `${unit.key}:${path}`;
    let cached = this.cache.get(key);
    if (cached?.code !== code) {
      cached = { code, ...scanFile(path, code, this.root, unit.source.modules) };
      this.cache.set(key, cached);
    }
    return cached;
  }

  /**
   * The ids the code asks for (`t.byId`/`t.has` in every code source's
   * files) and every string it writes. A template argument is typed by TS (a
   * union of literal ids, or a family); without types its syntax gives the
   * family (`` `a-${x}` `` → `a-${string}`). Other arguments (a variable
   * typed as an id) are left to the typecheck.
   */
  private async idUses(): Promise<{ uses: ResolvedUse[]; strings: Set<string> }> {
    const uses: ResolvedUse[] = [];
    const strings = new Set<string>();
    for (const unit of this.codeUnits) {
      const oracle = await this.oracle(unit.source);
      for (const path of this.codeFiles(unit.source)) {
        const scan = this.scanned(unit, path);
        for (const text of scan.strings) strings.add(text);
        const file = relativePath(this.root, path);
        // Typed: the templates the calls are given (their ids checked against the source; a part not literal is an error) and every
        // other id-shaped template (an id built ahead, `const id = \`x-${kind}\` as const`: its ids count as used). A variable passed as is isn't typed: its type comes from the catalogue itself.
        const asked = scan.uses.filter((use) => use.literal === undefined && (use.template?.includes("${") ?? false));
        const askedAt = new Set(asked.map((use) => `${use.start}:${use.end}`));
        const built = scan.templates.filter((span) => !askedAt.has(`${span.start}:${span.end}`));
        const spans = [...asked, ...built];
        let printed: Array<string | undefined> = [];
        try {
          printed = oracle && spans.length ? await this.typesAt(oracle, file, scan.code, spans, "uses") : [];
        } catch (error) {
          logCaught(`fluent-kit/project idUses ${file}`, error);
        }
        const typed = (index: number) => {
          const text = printed[index];
          return text === undefined ? undefined : idsOfType(text);
        };
        asked.forEach((use, index) => {
          uses.push({ place: use.place, ...(typed(index) ?? { ids: [], loose: [use.template ?? ""] }), asked: true });
        });
        built.forEach((span, index) => {
          const type = typed(asked.length + index);
          if (type) uses.push({ place: { file, line: lineAt(scan.code, span.start) }, ...type, asked: false });
        });
        for (const use of scan.uses) if (use.literal !== undefined) uses.push({ place: use.place, ids: [use.literal], loose: [], asked: true });
      }
    }
    return { uses, strings };
  }

  /** What one generated file's sources define, merged by id, typed. */
  async extracted(catalogue: Catalogue, file: Catalogue["generated"][number], problems: Problem[]): Promise<Map<string, Extracted>> {
    const merged = new Map<string, Extracted>();
    const add = (item: Extracted) => {
      const known = merged.get(item.id);
      if (!known) return void merged.set(item.id, item);
      const where = placeOf(item);
      if (normalizeText(known.text) !== normalizeText(item.text)) {
        problems.push({
          level: "error",
          where,
          message: item.explicit
            ? t({ id: "cli-conflicting-id", msg: "{ $id }: one id, two texts (the other at { $other })" }, { id: item.id, other: placeOf(known) })
            : t(
                { id: "cli-hash-collision", msg: "{ $id }: hash collision with a different text at { $other }: give one of them an explicit id" },
                { id: item.id, other: placeOf(known) },
              ),
        });
        return;
      }
      known.places.push(...item.places);
      for (const note of item.notes) if (!known.notes.includes(note)) known.notes.push(note);
      for (const [name, type] of item.vars) {
        const before = known.vars.get(name);
        if (!before || before.kind === "unknown") known.vars.set(name, type);
        else if (type.kind !== "unknown" && JSON.stringify(before) !== JSON.stringify(type))
          problems.push({
            level: "warn",
            where,
            kind: "conflicting variable types",
            message: t(
              { id: "cli-conflicting-types", msg: "{ $id }: ${ $name } has another type than at { $other }" },
              { id: item.id, name, other: placeOf(known) },
            ),
          });
      }
    };
    for (const unit of file.codes) {
      const found: Found[] = [];
      const allow = new Set(unit.source.allow ?? []);
      const level = this.config.check.hardcoded;
      for (const path of this.codeFiles(unit.source)) {
        const cached = this.scanned(unit, path);
        found.push(...cached.found);
        problems.push(...cached.problems);
        if (level !== "off")
          for (const item of cached.hardcoded)
            if (!allow.has(item.text))
              problems.push({
                level,
                where: `${relativePath(this.root, path)}:${item.line}`,
                kind: "hardcoded text",
                message: t(
                  { id: "cli-hardcoded", msg: 'hardcoded text “{ $text }”: show it through t() (or list it in code({ "{" } allow { "}" }) if it\'s a name)' },
                  { text: item.text },
                ),
              });
      }
      const types = await this.typesOf(unit, found, problems);
      for (const item of found)
        add({
          id: item.id,
          explicit: item.explicit,
          text: item.text,
          context: item.context,
          notes: [...item.notes],
          places: [item.place],
          vars: types.get(item) ?? new Map<string, VarType>(),
        });
    }
    for (const source of file.custom) {
      let messages: readonly SourceMessage[] = [];
      try {
        messages = await source.read({ root: this.root, sourceLocale: catalogue.sourceLocale, report: (problem) => problems.push(problem) });
      } catch (error) {
        problems.push({
          level: "error",
          where: file.path,
          message: t(
            { id: "cli-source-error", msg: "the { $kind } source failed: { $detail }" },
            { kind: source.kind, detail: error instanceof Error ? error.message : String(error) },
          ),
        });
        continue;
      }
      for (const message of messages) add(generatedMessage(message, problems));
    }
    return merged;
  }

  /** Each call's variables: what it passes (typed by TS) plus what its text uses. */
  private async typesOf(unit: CodeUnit, found: Found[], problems: Problem[]): Promise<Map<Found, Map<string, VarType>>> {
    const out = new Map<Found, Map<string, VarType>>();
    const oracle = await this.oracle(unit.source);
    const byFile = new Map<string, Found[]>();
    for (const item of found) byFile.set(item.place.file, [...(byFile.get(item.place.file) ?? []), item]);
    for (const [file, items] of byFile) {
      const spans = items.flatMap((item) => item.passed ?? []);
      let printed: Array<string | undefined> = [];
      try {
        printed = oracle ? await this.typesAt(oracle, file, this.cache.get(`${unit.key}:${resolve(this.root, file)}`)?.code ?? "", spans, "vars") : [];
      } catch (error) {
        logCaught(`fluent-kit/project types ${file}`, error);
      }
      let next = 0;
      for (const item of items) {
        const message = codeMessage(item.id, item.text);
        const textVars = typeof message === "string" ? new Map<string, VarType>() : syntacticVars(message);
        const vars = new Map<string, VarType>();
        for (const arg of item.passed ?? []) {
          const text = printed[next++];
          const type = text === undefined ? undefined : classify(text);
          if (oracle && text !== undefined && !type)
            problems.push({
              level: "error",
              where: `${file}:${item.place.line}`,
              message: t(
                { id: "cli-variable-type", msg: "{ $id }: ${ $name } is { $type }: pass a number, a Date, a string (or wrap: number(x), date(x))" },
                { id: item.id, name: arg.name, type: text },
              ),
            });
          // TypeScript's answer first; without it (or where it has none), what the expression's shape says.
          vars.set(arg.name, type ?? arg.guess ?? textVars.get(arg.name) ?? { kind: "unknown" });
        }
        for (const [name, type] of textVars) {
          if (item.passed && !vars.has(name))
            problems.push({
              level: "error",
              where: `${file}:${item.place.line}`,
              message: t({ id: "cli-call-variable", msg: "{ $id }: the text uses ${ $name }, the call doesn't pass it" }, { id: item.id, name }),
            });
          if (!vars.has(name)) vars.set(name, type);
        }
        out.set(item, vars);
      }
    }
    return out;
  }

  /** The printed types at these spans: from the cache while the file's text is unchanged (`incremental`), else asked. */
  private async typesAt(
    oracle: TypeOracle,
    file: string,
    code: string,
    spans: ReadonlyArray<{ start: number; end: number }>,
    what: "vars" | "uses",
  ): Promise<Array<string | undefined>> {
    const path = resolve(this.root, file);
    const key = spans.map((span) => `${span.start}:${span.end}`).join(",");
    const known = this.typeCache.get(`${what}:${file}`);
    if (this.options.incremental && known && known.code === code && known.spans === key) return known.printed;
    const printed = await oracle.typesAt(path, spans);
    this.typeCache.set(`${what}:${file}`, { code, spans: key, printed });
    return printed;
  }

  /** `l10n extract`: the generated files, translation comments and outputs; with `check`, report differences. */
  async extract(check = false): Promise<{ problems: Problem[]; changed: string[] }> {
    const { problems, changed } = await this.run(check, true);
    return { problems, changed };
  }

  private async run(
    check: boolean,
    sync = false,
  ): Promise<{
    problems: Problem[];
    changed: string[];
    uses: ResolvedUse[];
    strings: Set<string>;
    extracted: Map<string, Map<string, Extracted>>;
  }> {
    const problems: Problem[] = [];
    const changed: string[] = [];
    const extractedBy = new Map<string, Map<string, Extracted>>();
    const { uses, strings } = await this.idUses();
    const sourcePaths = new Set(
      sync
        ? this.catalogues.flatMap((catalogue) =>
            [...this.catalogueFiles(catalogue, catalogue.sourceLocale), ...catalogue.generated].map(({ path }) => resolve(this.root, path)),
          )
        : [],
    );
    const emit = (path: string, text: string) => {
      const absolute = resolve(this.root, path);
      if (read(absolute) === text) return;
      changed.push(path);
      if (check) problems.push({ level: "error", where: path, message: t({ id: "cli-out-of-date", msg: "out of date: run `l10n extract`" }) });
      else writeIfChanged(absolute, text);
    };
    for (const catalogue of this.catalogues) {
      const all = new Map<string, Extracted>();
      const written = new Map<string, CatalogueFile>();
      const before = this.catalogueFiles(catalogue, catalogue.sourceLocale);
      const paths = new Set(before.map((file) => resolve(this.root, file.path)));
      const patterns = pathsOf(catalogue.config.files, catalogue.sourceLocale);
      for (const file of catalogue.generated) {
        const inFiles = paths.has(resolve(this.root, file.path)) || patterns.some((pattern) => matchGlob(pattern, file.path) || pattern === file.path);
        if (!inFiles)
          problems.push({
            level: "error",
            where: `${catalogue.name}: generate`,
            message: t(
              { id: "cli-generated-path", msg: "{ $path } isn't one of the catalogue's files in { $locale } ({ $patterns })" },
              { path: file.path, locale: catalogue.sourceLocale, patterns: patterns.join(", ") },
            ),
          });
        const extracted = await this.extracted(catalogue, file, problems);
        for (const [id, item] of extracted) all.set(id, item);
        const text = updateSource(read(resolve(this.root, file.path)) ?? "", extracted, file.path, problems, { used: this.config.used });
        written.set(resolve(this.root, file.path), { path: file.path, text });
      }
      extractedBy.set(catalogue.name, all);
      const withGenerated = (files: CatalogueFile[]) => {
        const present = new Set<string>();
        const source = files.map((file) => {
          const path = resolve(this.root, file.path);
          present.add(path);
          return { path: file.path, text: written.get(path)?.text ?? file.text };
        });
        for (const [path, file] of written) if (!present.has(path)) source.push({ ...file, path: relativePath(this.root, path) });
        return source;
      };
      if (sync) {
        const sources = translationSources(withGenerated(before).map((file) => file.text));
        const previous = translationSources(before.map((file) => file.text));
        // Write review markers while the previous source is still available for unstamped translations.
        for (const locale of catalogue.locales) {
          if (locale === catalogue.sourceLocale) continue;
          for (const file of this.catalogueFiles(catalogue, locale)) {
            const path = resolve(this.root, file.path);
            if (sourcePaths.has(path) || this.isWritten(path) || !existsSync(path)) continue;
            emit(file.path, syncTranslation(sources, previous, file.text, catalogue.sourceLocale));
          }
        }
      }
      for (const file of written.values()) emit(file.path, file.text);
      const source = withGenerated(check || !written.size ? before : this.catalogueFiles(catalogue, catalogue.sourceLocale));
      for (const output of catalogue.config.outputs ?? []) {
        if (output.kind === "types") {
          // The `.d.ts` is a build output (not committed): written even by a check, never a problem.
          const text = catalogueTypes(catalogue.name, source.map((file) => file.text).join("\n"), patterns.join(", "));
          if (writeIfChanged(resolve(this.root, output.file), text)) changed.push(output.file);
        } else if ("render" in output) {
          emit(output.file, await output.render({ root: this.root, catalogue: catalogue.name, source }));
        }
      }
    }
    return { problems, changed, uses, strings, extracted: extractedBy };
  }

  /**
   * `l10n types`: every catalogue's `.d.ts` from its source files as they are
   * on disk (no extraction, no TypeScript: fast, for a fresh checkout and
   * before a typecheck; the `.d.ts` is a build output, not committed).
   */
  types(): string[] {
    const written: string[] = [];
    for (const catalogue of this.catalogues)
      for (const output of catalogue.config.outputs ?? []) {
        if (output.kind !== "types") continue;
        const files = this.catalogueFiles(catalogue, catalogue.sourceLocale);
        const label = pathsOf(catalogue.config.files, catalogue.sourceLocale).join(", ");
        if (writeIfChanged(resolve(this.root, output.file), catalogueTypes(catalogue.name, files.map((file) => file.text).join("\n"), label)))
          written.push(output.file);
      }
    return written;
  }

  /**
   * A path of the config: relative to it, or a package's file
   * (`@scope/glossary/ru/terms.ftl`: a config naming a package's FTL
   * without knowing where the package is).
   */
  private file(path: string): string {
    const local = resolve(this.root, path);
    if (existsSync(local) || path.startsWith(".") || path.startsWith("/")) return local;
    try {
      return resolveFrom(path, this.root);
    } catch (error) {
      logCaught(`fluent-kit/project file ${path}`, error, "debug");
      return local;
    }
  }

  private sourceCatalogues(): SourceCatalogue[] {
    return this.catalogues.map((catalogue) => ({
      name: catalogue.name,
      unused: catalogue.config.check?.unused,
      files: this.catalogueFiles(catalogue, catalogue.sourceLocale).map((file) => ({ ...file, byHand: !this.isGenerated(catalogue, file.path) })),
    }));
  }

  /** `l10n check`: the generated files up to date, then every catalogue and translation, then the plugins' rules. */
  async check(): Promise<Problem[]> {
    const { problems, uses, strings, extracted } = await this.run(true);
    problems.push(...checkUses(this.sourceCatalogues(), uses, strings, this.config.check));
    for (const catalogue of this.catalogues) {
      const source = catalogue.sourceLocale;
      problems.push(
        ...checkCatalogue(
          {
            source: this.catalogueFiles(catalogue, source),
            sourceTerms: this.externalText(catalogue, source),
            sourceLocale: source,
            translations: catalogue.locales
              .filter((locale) => locale !== source)
              .map((locale) => ({
                locale,
                where: pathsOf(catalogue.config.files, locale).join(", ") || `${catalogue.name} (${locale})`,
                files: this.catalogueFiles(catalogue, locale),
                terms: this.externalText(catalogue, locale),
              })),
            extracted: extracted.get(catalogue.name) ?? new Map(),
            byHand: catalogue.generated.length === 0,
            functions: this.config.runtime.functions,
          },
          this.config.check,
        ),
      );
    }
    for (const plugin of this.config.plugins) {
      if (!plugin.check) continue;
      try {
        const found = await plugin.check({
          root: this.root,
          sourceLocale: this.config.sourceLocale,
          catalogues: this.catalogues.map((catalogue) => ({
            name: catalogue.name,
            sourceLocale: catalogue.sourceLocale,
            files: Object.fromEntries(catalogue.locales.map((locale) => [locale, this.catalogueFiles(catalogue, locale).map(withMessages)])),
          })),
          code: [...extracted.values()].flatMap((items) =>
            [...items.values()].filter((item) => !item.generated).map((item) => ({ id: item.id, where: placeOf(item) })),
          ),
        });
        problems.push(...found.map((problem) => ({ ...problem, kind: `plugin ${plugin.name}`, message: `[${plugin.name}] ${problem.message}` })));
      } catch (error) {
        problems.push({
          level: "error",
          where: "l10n.config.ts",
          message: t(
            { id: "cli-plugin-error", msg: "plugin { $plugin } failed: { $detail }" },
            { plugin: plugin.name, detail: error instanceof Error ? error.message : String(error) },
          ),
        });
      }
    }
    return problems;
  }

  /** `l10n stamp <locale>`: marks that locale's translations as made from the current source. */
  stamp(locale: string, options: { ids?: readonly string[]; beforeWrite?: (count: number) => void } = {}): string[] {
    const ids = options.ids?.length ? new Set(options.ids) : undefined;
    const found = new Set<string>();
    const edits = new Map<string, string>();
    let count = 0;
    for (const catalogue of this.catalogues) {
      if (locale === catalogue.sourceLocale) continue;
      const source = this.catalogueFiles(catalogue, catalogue.sourceLocale)
        .map((file) => file.text)
        .join("\n\n");
      if (!source) continue;
      for (const file of this.catalogueFiles(catalogue, locale)) {
        const path = resolve(this.root, file.path);
        const previous = edits.get(path) ?? file.text;
        const result = planStamps(source, previous, catalogue.sourceLocale, ids);
        for (const id of result.found) found.add(id);
        if (result.text !== previous) edits.set(path, result.text);
        count += result.count;
      }
    }
    const unknown = ids ? [...ids].filter((id) => !found.has(id)) : [];
    if (unknown.length)
      throw new StampError(
        t({ id: "cli-stamp-unknown", msg: "no translation with a source in { $locale } for: { $ids }" }, { locale, ids: unknown.join(", ") }),
      );
    options.beforeWrite?.(count);
    const written: string[] = [];
    for (const [path, text] of edits) if (writeIfChanged(path, text)) written.push(relativePath(this.root, path));
    return written;
  }

  /** `l10n prune`: remove unused source messages and obsolete translations. */
  async prune(dryRun = false): Promise<Array<{ path: string; unused: string[]; obsolete: string[] }>> {
    const sources = this.sourceCatalogues();
    const levels = this.config.check;
    const unused = sources.some((source) => (source.unused ?? levels.unused) !== "off" && source.files.some((file) => file.byHand))
      ? await this.idUses().then(({ uses, strings }) => checkUses(sources, uses, strings, levels))
      : [];
    const edits = planPrune(
      this.root,
      sources.map((source, index) => {
        const catalogue = this.catalogues[index]!;
        return {
          source: source.files,
          unused: (source.unused ?? levels.unused) !== "off",
          translations: catalogue.locales.filter((locale) => locale !== catalogue.sourceLocale).map((locale) => this.catalogueFiles(catalogue, locale)),
        };
      }),
      unused.flatMap((problem) => (problem.kind === "unused" && problem.entry ? [problem.entry] : [])),
      (path) => !this.isWritten(path) && existsSync(path),
    );
    const removed = [];
    for (const { path, text, ...ids } of edits) {
      if (!dryRun) writeIfChanged(path, text);
      removed.push({ path: relativePath(this.root, path), ...ids });
    }
    return removed;
  }

  /** `l10n extract --watch`: re-extracts on a source change (TS kept open; changed files re-read). */
  watch(onRun: (result: { problems: Problem[]; changed: string[]; ms: number }) => void): () => void {
    const dirs = new Set(this.codeUnits.flatMap((unit) => unit.source.include.map((include) => resolve(this.root, include.replace(/\/?\*.*$/, "")))));
    const outputs = new Set(
      this.catalogues
        .flatMap((catalogue) => [...catalogue.generated.map((file) => file.path), ...(catalogue.config.outputs ?? []).map((output) => output.file)])
        .map((path) => resolve(this.root, path)),
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = Promise.resolve();
    const pending = new Set<string>();
    const run = () => {
      const files = [...pending];
      pending.clear();
      // A failed run (a file gone mid-save, a write refused) is reported; the next change runs again.
      running = running
        .then(async () => {
          const started = performance.now();
          await this.refreshTypes(files);
          const result = await this.extract();
          onRun({ ...result, ms: performance.now() - started });
        })
        .catch((error: unknown) => logCaught("extract --watch", error));
    };
    const watchers = [...dirs].map((dir) =>
      watch(existsSync(dir) ? dir : dirname(dir), { recursive: true }, (_event, name) => {
        if (!name || !/\.[cm]?[jt]sx?$/.test(name)) return;
        const path = resolve(existsSync(dir) ? dir : dirname(dir), name);
        if (outputs.has(path)) return;
        pending.add(path);
        clearTimeout(timer);
        timer = setTimeout(run, 50);
      }),
    );
    return () => {
      for (const watcher of watchers) watcher.close();
      clearTimeout(timer);
    };
  }

  /** Tells the TS projects these files changed (`--watch`). */
  async refreshTypes(files: string[]): Promise<void> {
    await Promise.all([...this.oracles.values()].map(async (oracle) => (await oracle)?.refresh(files)));
  }

  async close(): Promise<void> {
    for (const oracle of this.oracles.values()) await (await oracle)?.close();
    this.oracles.clear();
  }
}

/** A message from a source other than the code, as the source catalogue takes it. */
function generatedMessage(message: SourceMessage, problems: Problem[]): Extracted {
  const place = { file: message.origin.file, line: message.origin.line ?? 0, at: message.origin.path?.join(".") };
  const text = withAttributes(message.value ?? "", message.attributes);
  const parsed = codeMessage(message.id, text);
  if (typeof parsed === "string") problems.push({ level: "error", where: placeOf({ places: [place] }), message: `${message.id}: ${parsed}` });
  return {
    id: message.id,
    explicit: true,
    text,
    notes: message.comment ? [message.comment] : [],
    places: [place],
    vars: typeof parsed === "string" ? new Map() : syntacticVars(parsed),
    generated: true,
  };
}

/** A catalogue file with its messages as the parser reads them (for the plugins' checks). */
function withMessages(file: CatalogueFile): CatalogueFile & { messages: Array<{ id: string; attributes: string[]; line: number }> } {
  const messages = parse(file.text).body.flatMap((entry) =>
    entry instanceof ftl.Message
      ? [{ id: entry.id.name, attributes: entry.attributes.map((attribute) => attribute.id.name), line: lineAt(file.text, entry.span?.start ?? 0) }]
      : [],
  );
  return { ...file, messages };
}
