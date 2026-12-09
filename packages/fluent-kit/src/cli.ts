#!/usr/bin/env node
import { t, localizeCli } from "./cli-l10n.js";
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { changedWarnings, GitError, reportProblems } from "./check-output.js";
import { MergeError, mergeFiles, setupGit, ATTRIBUTES_LINE } from "./merge.js";
import { ConfigError, configsIn, Project, StampError } from "./project.js";

/**
 * `l10n extract [--check] [--watch [--full]] [--no-types]`: the source catalogues,
 * and their `.d.ts` from the code (`--check`: write nothing,
 * fail if anything would change). `l10n check`: extraction up to date, then
 * every catalogue and translation. `l10n types`: only the `.d.ts`, from the
 * source catalogues on disk (fast; a build output, not committed: run before
 * a typecheck). `l10n stamp <locale> [id…]`: translations marked as made
 * from the current source. `l10n prune`: remove unused and obsolete messages.
 * `l10n merge` (a Git merge driver, no config read) and `l10n setup-git`.
 * Config: the first of `l10n.config.{ts,mts,js,mjs}` in the working directory (the others ignored with a warning), or `--config <path>`.
 * Exit codes: 0 done, 1 problems found, 2 usage, config or Git errors.
 */

const FLAGS: Record<string, readonly string[]> = {
  extract: ["--check", "--watch", "--full", "--no-types"],
  check: ["--no-types", "--summary", "--verbose", "--changed"],
  types: [],
  stamp: ["--all"],
  prune: ["--dry-run"],
  merge: [],
  "setup-git": ["--command"],
};

const usage = (message: string): never => {
  console.error(t({ id: "cli-usage-error", msg: 'l10n: { $message }\nRun "l10n --help" for usage.' }, { message }));
  process.exit(2);
};

const configPath = () => t({ id: "cli-config-path", msg: "--config needs a path" });

async function main(): Promise<void> {
  try {
    localizeCli();
  } catch (error) {
    console.error(
      t(
        { id: "cli-locale-load-error", msg: "l10n: cannot load CLI translations: { $error }" },
        { error: error instanceof Error ? error.message : String(error) },
      ),
    );
    process.exit(2);
  }

  const args = process.argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    console.log(
      t({
        id: "cli-help",
        comment: "Keep command and option names and config filenames as written.",
        msg: `Usage: l10n <command> [options]
{ "" }
Commands:
  extract            write the source catalogues and .d.ts from the code (default)
                     refresh translation context and mark changed source texts for review
    --check          write nothing; exit 1 if anything would change
    -w, --watch      keep running and extract on every change
    --full           with --watch: type every file on every run
    --no-types       skip the TypeScript API (variables typed from the syntax)
  check              extraction up to date, then every catalogue and translation
    --summary        summarize warnings by kind and file
    --verbose        show each warning (the default unless configured otherwise)
    --changed[=ref]   detail warnings for staged entries vs HEAD, or working tree entries vs ref
  types              only the .d.ts, from the source catalogues on disk
  stamp <locale> [id…]  mark reviewed translations and clear their l10n-todo
    --all            explicitly stamp all translations for the locale
  prune              remove unused source messages and obsolete translations
    --dry-run        list removals without writing files
  merge <base> <ours> <theirs> [marker-size] [path]
                     Git merge driver for .ftl files: resolves conflicts
                     that differ only in @used lines
  setup-git          set up that driver in this repository's Git config
    --command=<cmd>  how Git runs l10n (default: node_modules/.bin/l10n)
{ "" }
Options:
  --config <path>    the config file (default: the first of l10n.config.{ "{" }ts,mts,js,mjs{ "}" }
                     in the working directory)
  -h, --help         show this help
  -v, --version      show the version
{ "" }
Exit codes: 0 done, 1 problems found, 2 usage, config or Git error.`,
      }),
    );
    process.exit(0);
  }
  if (args.includes("-v") || args.includes("--version")) {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    console.log(pkg.version);
    process.exit(0);
  }

  let config: string | undefined;
  const rest: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] as string;
    if (arg === "--config") {
      const value = args[++index];
      config = value === undefined || value.startsWith("-") ? usage(configPath()) : value;
    } else if (arg.startsWith("--config=")) config = arg.slice("--config=".length) || usage(configPath());
    else rest.push(arg);
  }

  const positional = rest.filter((arg) => !arg.startsWith("-"));
  const ALIASES: Record<string, string> = { "-w": "--watch" };
  const command = positional[0] ?? "extract";
  const changedOptions = rest.filter((arg) => arg === "--changed" || arg.startsWith("--changed="));
  const changedRef = changedOptions[0]?.match(/^--changed=(.*)$/s)?.[1];
  const commandOptions = rest.filter((arg) => arg.startsWith("--command="));
  const flags = new Set(
    rest
      .filter((arg) => arg.startsWith("-"))
      .map((arg) => (arg.startsWith("--changed=") ? "--changed" : arg.startsWith("--command=") ? "--command" : (ALIASES[arg] ?? arg))),
  );
  const known = FLAGS[command] ?? usage(t({ id: "cli-unknown-command", msg: 'unknown command "{ $command }"' }, { command }));
  for (const flag of flags)
    if (!known.includes(flag)) usage(t({ id: "cli-unknown-option", msg: 'unknown option "{ $flag }" for "{ $command }"' }, { flag, command }));
  if (flags.has("--full") && !flags.has("--watch")) usage(t({ id: "cli-full-without-watch", msg: "--full only goes with --watch" }));
  if (flags.has("--check") && flags.has("--watch")) usage(t({ id: "cli-check-with-watch", msg: "--check and --watch don't go together" }));
  if (changedOptions.length > 1 || changedRef === "") usage(t({ id: "cli-changed-option", msg: "use --changed or --changed=<ref> once" }));
  if (["--summary", "--verbose", "--changed"].filter((flag) => flags.has(flag)).length > 1)
    usage(t({ id: "cli-output-option", msg: "choose one of --summary, --verbose and --changed" }));
  const locale = positional[1];
  const ids = positional.slice(2);
  if (command === "stamp" && !locale) usage(t({ id: "cli-stamp-locale", msg: "stamp needs a locale: l10n stamp <locale> [id…]" }));
  if (command === "stamp" && flags.has("--all") && ids.length) usage(t({ id: "cli-stamp-all-with-ids", msg: "--all and message ids don't go together" }));
  const maxArguments = command === "stamp" ? Infinity : command === "merge" ? 6 : 1;
  if (positional.length > maxArguments)
    usage(t({ id: "cli-unexpected-argument", msg: 'unexpected argument "{ $argument }"' }, { argument: positional.at(-1)! }));

  // Neither reads the config: Git runs `merge` wherever, `setup-git` runs in `prepare`.
  if (command === "merge") {
    const [, base, ours, theirs, size] = positional;
    if (theirs === undefined) usage(t({ id: "cli-merge-arguments", msg: "merge needs three files: l10n merge <base> <ours> <theirs> [marker-size] [path]" }));
    const markerSize = size === undefined ? 7 : Number(size);
    if (!Number.isInteger(markerSize) || markerSize < 1)
      usage(t({ id: "cli-merge-marker-size", msg: 'the marker size must be a positive whole number, not "{ $size }"' }, { size: size! }));
    try {
      process.exitCode = mergeFiles(base!, ours!, theirs!, markerSize);
    } catch (error) {
      if (!(error instanceof MergeError)) throw error;
      console.error(`l10n: ${positional[5] ?? ours}: ${error.message}`);
      process.exitCode = 2;
    }
    return;
  }
  if (command === "setup-git") {
    const custom = commandOptions.at(-1)?.slice("--command=".length);
    if (commandOptions.length > 1 || custom === "") usage(t({ id: "cli-setup-git-command", msg: "use --command=<cmd> once" }));
    try {
      const result = setupGit(process.cwd(), custom);
      if (!result.repository) {
        console.log(t({ id: "cli-setup-git-no-repository", msg: "[l10n] not in a Git repository: merge driver not set up" }));
        return;
      }
      console.log(t({ id: "cli-setup-git-done", msg: "[l10n] Git merge driver l10n: { $driver }" }, { driver: result.driver }));
      if (!result.attributes)
        console.log(
          t(
            {
              id: "cli-setup-git-attributes",
              msg: "[l10n] no .gitattributes line uses it yet; add one for your catalogues, such as:\n{ $line }",
              comment: "Keep the .gitattributes line as written.",
            },
            { line: ATTRIBUTES_LINE },
          ),
        );
    } catch (error) {
      if (!(error instanceof MergeError)) throw error;
      console.error(`l10n: ${error.message}`);
      process.exitCode = 2;
    }
    return;
  }

  if (config === undefined) {
    const [used, ...ignored] = configsIn(process.cwd()).map((path) => relative(process.cwd(), path));
    if (ignored.length)
      console.warn(
        t(
          { id: "cli-config-ignored", msg: "l10n: using { $used }; ignored { $ignored } (pass --config to choose)" },
          { used: used!, ignored: ignored.join(", ") },
        ),
      );
  }

  const load = async (): Promise<Project> => {
    try {
      return await Project.load(
        process.cwd(),
        { types: command !== "types" && !flags.has("--no-types"), incremental: flags.has("--watch") && !flags.has("--full") },
        config,
      );
    } catch (error) {
      if (!(error instanceof ConfigError)) throw error;
      console.error(`l10n: ${error.message}`);
      return process.exit(2);
    }
  };
  const project = await load();

  if (command === "extract" && flags.has("--watch")) {
    const first = await project.extract();
    reportProblems(first.problems);
    console.log(
      t(
        { id: "cli-watching", msg: "[l10n] watching ({ $mode }); { $count } file(s) written" },
        {
          mode: flags.has("--full")
            ? t({ id: "cli-watch-full", msg: "every file typed on every run" })
            : t({ id: "cli-watch-incremental", msg: "only changed files typed again" }),
          count: first.changed.length,
        },
      ),
    );
    project.watch(({ problems, changed, ms }) => {
      reportProblems(problems);
      console.log(
        t(
          { id: "cli-watch-result", msg: "[l10n] { $files } ({ $ms } ms)" },
          { files: changed.length ? changed.join(", ") : t({ id: "cli-watch-no-changes", msg: "nothing changed" }), ms: ms.toFixed(0) },
        ),
      );
    });
  } else {
    let status = 0;
    try {
      if (command === "extract") {
        const { problems, changed } = await project.extract(flags.has("--check"));
        if (reportProblems(problems)) status = 1;
        if (!flags.has("--check"))
          console.log(
            `[l10n] ${changed.length ? t({ id: "cli-extract-written", msg: "written: { $files }" }, { files: changed.join(", ") }) : t({ id: "cli-extract-up-to-date", msg: "up to date" })}`,
          );
      } else if (command === "check") {
        const output = flags.has("--summary") ? "summary" : flags.has("--verbose") ? "verbose" : project.config.check.output;
        const mode = flags.has("--changed") ? changedWarnings(project.root, changedRef) : output;
        if (reportProblems(await project.check(), mode)) status = 1;
      } else if (command === "types") {
        const written = project.types();
        console.log(
          t(
            { id: "cli-types-status", msg: "[l10n] types { $status }" },
            {
              status: written.length
                ? t({ id: "types-written", msg: "written: { $files }" }, { files: written.join(", ") })
                : t({ id: "types-up-to-date", msg: "up to date" }),
            },
          ),
        );
      } else if (command === "stamp" && locale) {
        const written = project.stamp(locale, {
          ids,
          beforeWrite(count) {
            if (ids.length) return;
            const message = t(
              {
                id: "cli-stamping",
                msg: "[l10n] stamping { $count } translation(s) in { $locale }",
                comment: "The count is the number of stamps that will change. The locale is the target translation locale.",
              },
              { count, locale },
            );
            if (flags.has("--all")) console.log(message);
            else
              console.warn(
                t(
                  {
                    id: "cli-stamp-warning",
                    msg: "warn: { $message }; pass message ids to stamp only selected translations, or --all to confirm bulk stamping",
                  },
                  { message },
                ),
              );
          },
        });
        console.log(
          t({ id: "cli-stamped", msg: "[l10n] stamped: { $files }" }, { files: written.join(", ") || t({ id: "stamp-no-changes", msg: "nothing" }) }),
        );
      } else if (command === "prune") {
        const dryRun = flags.has("--dry-run");
        const removed = await project.prune(dryRun);
        const action = dryRun ? t({ id: "cli-prune-planned", msg: "would remove" }) : t({ id: "cli-prune-removed", msg: "removed" });
        for (const { path, unused, obsolete } of removed) {
          for (const id of unused) console.log(t({ id: "cli-prune-unused", msg: "[l10n] { $action } { $path }: { $id } (unused)" }, { action, path, id }));
          for (const id of obsolete)
            console.log(t({ id: "cli-prune-obsolete", msg: "[l10n] { $action } { $path }: { $id } (obsolete)" }, { action, path, id }));
        }
        if (!removed.length) console.log(t({ id: "cli-prune-empty", msg: "[l10n] nothing to prune" }));
      }
    } catch (error) {
      if (!(error instanceof GitError || error instanceof StampError)) throw error;
      console.error(`l10n: ${error.message}`);
      status = error instanceof StampError ? 1 : 2;
    } finally {
      await project.close();
    }
    process.exitCode = status;
  }
}

await main();
