/**
 * The bundler plugin (one unplugin factory; entries `/vite`, `/rollup`,
 * `/rolldown`, `/webpack`, `/rspack`, `/esbuild`, `/bun`): the `l10n` CLI's
 * work inside a build. Like a formatter, it checks by default and writes only
 * when asked.
 *
 * - **Check** (`check`, default `"error"`): each file's calls as it passes
 *   through the bundler (a text that isn't a literal, an aliased `t`…, with
 *   its position: Vite's overlay in a dev server), and at the end of a build
 *   `l10n check` (catalogues in step with the code, every translation).
 *   A one-shot build fails on errors; a dev server or a watch rebuild only
 *   reports them.
 * - **Write** (`write`, default `false`): the generated catalogues and the
 *   `.d.ts` kept in step with the code, at a build's start and shortly after
 *   a code file changes: `l10n extract` without a watch process. Typically on
 *   in development only (`write: command === "serve"`).
 * - **Catalogues as modules:** `import { loadCatalogue } from
 *   "virtual:fluent/<catalogue>"` gives each locale as a lazily imported
 *   chunk (`LoadedCatalogue`, what `l10nFrom` takes); the FTL files are
 *   watched, so an edited translation reloads.
 *
 * The project (and the TypeScript service, a process of its own) stays open
 * while the bundler watches, so a rebuild re-types only the changed files; it
 * is closed when the watcher, the dev server or the one-shot build ends.
 */
import type { LoadedCatalogue } from "@jag-k/fluent";
import type { UnpluginFactory } from "unplugin";
import { createProject } from "./api.js";
import { logCaught } from "./log.js";
import type { Project } from "./project.js";
import type { Problem } from "./scan.js";

export interface FluentPluginOptions {
  /** The config file, relative to `root` (default: the first of `l10n.config.{ts,mts,js,mjs}` there). */
  config?: string | undefined;
  /** The project's folder (default: Vite's `root`, else the working directory). */
  root?: string | undefined;
  /** Write the generated catalogues and `.d.ts` while building (default `false`: only check that they are up to date). */
  write?: boolean | undefined;
  /**
   * `"error"` (default): a one-shot build fails on errors (calls, `l10n check`); `"warn"`: only reported; `false`: no
   * checks. A dev server or a watch rebuild never fails, it reports.
   */
  check?: "error" | "warn" | false | undefined;
  /** Type the variables with TypeScript when it is installed (default `true`; `false` = syntactic hints only, faster). */
  types?: boolean | undefined;
}

/** The public id of a catalogue's module, and the internal one of a catalogue in one locale. */
const INDEX = "virtual:fluent/";
const LOCALE = "virtual:fluent-locale/";
/** Resolved ids start with `\0`: other plugins leave them alone. */
const RESOLVED = "\0";
/** How long after the last changed file the catalogues are looked at again (a save often touches several). */
const DEBOUNCE_MS = 50;
const CODE = /\.[cm]?[jt]sx?$/;

const print = (problems: readonly Problem[]) => {
  for (const problem of problems) console[problem.level === "error" ? "error" : "warn"](`[fluent] ${problem.level}: ${problem.where}: ${problem.message}`);
};

/** `src/a.ts:12` → the line, for a bundler's message location. */
const lineOf = (where: string): number | undefined => {
  const line = Number(/:(\d+)$/.exec(where)?.[1]);
  return Number.isFinite(line) && line > 0 ? line : undefined;
};

export const fluentPlugin: UnpluginFactory<FluentPluginOptions | undefined> = (options = {}) => {
  const { write = false, check = "error", types = true } = options;
  let root = options.root;
  /** Whether the bundler keeps running (a dev server, a watch mode): problems are reported, never fatal. */
  let watching = false;
  /** Vite's dev server: its `buildEnd` is its shutdown. */
  let serving = false;
  /** esbuild closes the project in `onDispose` (after a one-shot build too), not at each build's end. */
  let disposes = false;
  let project: Promise<Project> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> = Promise.resolve();
  const changed = new Set<string>();
  const seen = new Map<string, string>();
  /** A call's error already failed this build: its end doesn't throw another one over it. */
  let failed = false;

  const open = () => (project ??= createProject({ cwd: root ?? process.cwd(), config: options.config, types, incremental: true }));

  const close = async () => {
    clearTimeout(timer);
    await running;
    const current = project;
    project = undefined;
    seen.clear();
    await (await current)?.close();
  };

  /** The catalogues looked at again (written, or checked to be up to date), one run at a time. */
  const refresh = () => {
    const files = [...changed];
    changed.clear();
    const run = running.then(async () => {
      const current = await open();
      if (files.length) await current.refreshTypes(files);
      const result = await current.extract(!write);
      print(result.problems);
      if (write && result.changed.length) console.log(`[fluent] written: ${result.changed.join(", ")}`);
    });
    // The caller reports a failure (or fails the build); the queue goes on, so the next change runs again.
    running = run.catch((error: unknown) => logCaught("fluent plugin", error, "debug"));
    return run;
  };

  const schedule = (file: string) => {
    changed.add(file);
    clearTimeout(timer);
    timer = setTimeout(() => void refresh().catch((error: unknown) => console.error("[fluent] extraction failed:", error)), DEBOUNCE_MS);
    // A one-shot build must not wait for it: buildEnd flushes it.
    timer.unref?.();
  };

  const moduleOf = async (id: string, watch: (file: string) => void): Promise<string | undefined> => {
    const current = await open();
    if (id.startsWith(INDEX)) {
      const name = id.slice(INDEX.length);
      const catalogue = current.catalogues.find((item) => item.name === name);
      if (!catalogue) throw new Error(`[fluent] no catalogue "${name}" in the config (it has ${current.catalogues.map((item) => item.name).join(", ")})`);
      const loaders = catalogue.locales.map((locale) => `  ${JSON.stringify(locale)}: () => import(${JSON.stringify(`${LOCALE}${name}/${locale}`)})`);
      return [
        `export const sourceLocale = ${JSON.stringify(catalogue.sourceLocale)};`,
        `export const locales = ${JSON.stringify(catalogue.locales)};`,
        `const loaders = {\n${loaders.join(",\n")}\n};`,
        "export default loaders;",
        "/** The catalogue's locale for a requested one: itself, else without its last subtags (`ru-RU` → `ru`), else the source locale. */",
        "export function localeFor(locale) {",
        '  for (let tag = String(locale ?? "").replaceAll("_", "-").toLowerCase(); tag; tag = tag.slice(0, Math.max(0, tag.lastIndexOf("-")))) {',
        "    const found = locales.find((item) => item.toLowerCase() === tag);",
        "    if (found) return found;",
        "  }",
        "  return sourceLocale;",
        "}",
        "/** A locale's catalogue (`localeFor`: `ru-RU` gets `ru`, an unknown locale the source locale's). */",
        "export function loadCatalogue(locale) {",
        "  return loaders[localeFor(locale)]().then((module) => module.default);",
        "}",
      ].join("\n");
    }
    if (id.startsWith(LOCALE)) {
      const [name = "", locale = ""] = id.slice(LOCALE.length).split("/");
      const { catalogue, files } = current.loadCatalogue(name, locale);
      for (const file of files) watch(file);
      return `export default ${JSON.stringify(catalogue satisfies LoadedCatalogue)};`;
    }
    return undefined;
  };

  return {
    name: "fluent",
    // The source as written (positions, and before other plugins rewrite the calls).
    enforce: "pre",
    // Each bundler says in its own way whether it keeps running, and when it stops.
    vite: {
      configResolved(config) {
        root ??= config.root;
        serving = config.command === "serve";
        watching = serving || Boolean(config.build.watch);
      },
      closeWatcher: close,
    },
    rollup: {
      buildStart() {
        watching = this.meta.watchMode;
      },
      closeWatcher: close,
    },
    rolldown: {
      buildStart() {
        watching = this.meta.watchMode;
      },
      closeWatcher: close,
    },
    webpack(compiler) {
      compiler.hooks.watchRun.tap("fluent", () => {
        watching = true;
      });
      compiler.hooks.watchClose.tap("fluent", () => void close());
      compiler.hooks.shutdown.tapPromise("fluent", close);
    },
    rspack(compiler) {
      compiler.hooks.watchRun.tap("fluent", () => {
        watching = true;
      });
      compiler.hooks.watchClose.tap("fluent", () => void close());
      compiler.hooks.shutdown.tapPromise("fluent", close);
    },
    esbuild: {
      setup(build) {
        // Called after a one-shot build() and when a watch context is disposed: the build's end in both cases.
        disposes = true;
        build.onDispose(() => void close());
      },
    },

    async buildStart() {
      failed = false;
      if (write) await refresh();
    },

    resolveId: {
      filter: { id: /^virtual:fluent(-locale)?\// },
      handler(id) {
        return id.startsWith(INDEX) || id.startsWith(LOCALE) ? RESOLVED + id : null;
      },
    },
    load: {
      filter: { id: /^\0virtual:fluent(-locale)?\// },
      async handler(id) {
        if (!id.startsWith(RESOLVED)) return null;
        return (await moduleOf(id.slice(RESOLVED.length), (file) => this.addWatchFile(file))) ?? null;
      },
    },

    transformInclude(id) {
      return (write || check !== false) && !id.startsWith(RESOLVED) && CODE.test(id.split("?")[0] ?? "");
    },
    async transform(code, id) {
      const file = id.split("?")[0] ?? id;
      const current = await open();
      if (!current.isCodeFile(file) || current.isWritten(file)) return null;
      // This file's calls, at their place: an error stops the module (Vite's overlay, until fixed).
      if (check !== false)
        for (const problem of current.problemsIn(file, code)) {
          const line = lineOf(problem.where);
          const message = { message: `[fluent] ${problem.message}`, id: file, ...(line ? { loc: { file, line, column: 0 } } : {}) };
          if (problem.level === "error" && check === "error") {
            failed = true;
            this.error(message);
          } else this.warn(message);
        }
      // The first pass of a build is covered by the run at its start (write) or its end (check).
      const before = seen.get(file);
      seen.set(file, code);
      if (before !== undefined && before !== code) schedule(file);
      return null;
    },

    async buildEnd() {
      if (!project) return;
      if (serving) return close();
      clearTimeout(timer);
      if (changed.size) await refresh();
      await running;
      const current = await project;
      try {
        if (check !== false) {
          const problems = await current.check();
          print(problems);
          const errors = problems.filter((problem) => problem.level === "error");
          if (check === "error" && !watching && !failed && errors.length) throw new Error(`[fluent] l10n check: ${errors.length} error(s)`);
        }
      } finally {
        if (!watching && !disposes) await close();
      }
    },
  };
};
