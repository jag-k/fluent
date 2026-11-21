#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { ConfigError, configsIn, Project } from "./project.js";
import type { Problem } from "./scan.js";

/**
 * `l10n extract [--check] [--watch [--full]] [--no-types]`: the source catalogues,
 * and their `.d.ts` from the code (`--check`: write nothing,
 * fail if anything would change). `l10n check`: extraction up to date, then
 * every catalogue and translation. `l10n types`: only the `.d.ts`, from the
 * source catalogues on disk (fast; a build output, not committed: run before
 * a typecheck). `l10n stamp <locale>`: that locale's
 * translations marked as made from the current source.
 * Config: the first of `l10n.config.{ts,mts,js,mjs}` in the working directory (the others ignored with a warning), or `--config <path>`.
 * Exit codes: 0 done, 1 problems (errors found, `--check` would write), 2 usage or config.
 */

const HELP = `Usage: l10n <command> [options]

Commands:
  extract            write the source catalogues and .d.ts from the code (default)
    --check          write nothing; exit 1 if anything would change
    -w, --watch      keep running and extract on every change
    --full           with --watch: type every file on every run
    --no-types       skip the TypeScript API (variables typed from the syntax)
  check              extraction up to date, then every catalogue and translation
  types              only the .d.ts, from the source catalogues on disk
  stamp <locale>     mark the locale's translations as made from the current source

Options:
  --config <path>    the config file (default: the first of l10n.config.{ts,mts,js,mjs}
                     in the working directory)
  -h, --help         show this help
  -v, --version      show the version

Exit codes: 0 done, 1 problems found, 2 usage or config error.`;

const FLAGS: Record<string, readonly string[]> = {
  extract: ["--check", "--watch", "--full", "--no-types"],
  check: ["--no-types"],
  types: [],
  stamp: [],
};

const usage = (message: string): never => {
  console.error(`l10n: ${message}\nRun "l10n --help" for usage.`);
  process.exit(2);
};

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
  console.log(HELP);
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
    config = value === undefined || value.startsWith("-") ? usage("--config needs a path") : value;
  } else if (arg.startsWith("--config=")) config = arg.slice("--config=".length) || usage("--config needs a path");
  else rest.push(arg);
}

const positional = rest.filter((arg) => !arg.startsWith("-"));
const ALIASES: Record<string, string> = { "-w": "--watch" };
const flags = new Set(rest.filter((arg) => arg.startsWith("-")).map((arg) => ALIASES[arg] ?? arg));
const command = positional[0] ?? "extract";
const known = FLAGS[command] ?? usage(`unknown command "${command}"`);
for (const flag of flags) if (!known.includes(flag)) usage(`unknown option "${flag}" for "${command}"`);
if (flags.has("--full") && !flags.has("--watch")) usage("--full only goes with --watch");
if (flags.has("--check") && flags.has("--watch")) usage("--check and --watch don't go together");
const locale = positional[1];
if (command === "stamp" && !locale) usage("stamp needs a locale: l10n stamp <locale>");
if (positional.length > (command === "stamp" ? 2 : 1)) usage(`unexpected argument "${positional.at(-1)}"`);

if (config === undefined) {
  const [used, ...ignored] = configsIn(process.cwd()).map((path) => relative(process.cwd(), path));
  if (ignored.length) console.warn(`l10n: using ${used}; ignored ${ignored.join(", ")} (pass --config to choose)`);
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

const report = (problems: Problem[]) => {
  for (const problem of problems) console[problem.level === "error" ? "error" : "warn"](`${problem.level}: ${problem.where}: ${problem.message}`);
  return problems.some((problem) => problem.level === "error");
};

if (command === "extract" && flags.has("--watch")) {
  const first = await project.extract();
  report(first.problems);
  console.log(
    `[l10n] watching (${flags.has("--full") ? "every file typed on every run" : "only changed files typed again"}); ${first.changed.length} file(s) written`,
  );
  project.watch(({ problems, changed, ms }) => {
    report(problems);
    console.log(`[l10n] ${changed.length ? changed.join(", ") : "nothing changed"} (${ms.toFixed(0)} ms)`);
  });
} else {
  let failed = false;
  if (command === "extract") {
    const { problems, changed } = await project.extract(flags.has("--check"));
    failed = report(problems);
    if (!flags.has("--check")) console.log(`[l10n] ${changed.length ? `written: ${changed.join(", ")}` : "up to date"}`);
  } else if (command === "check") {
    failed = report(await project.check());
  } else if (command === "types") {
    const written = project.types();
    console.log(`[l10n] types ${written.length ? `written: ${written.join(", ")}` : "up to date"}`);
  } else if (command === "stamp" && locale) {
    const written = project.stamp(locale);
    console.log(`[l10n] stamped: ${written.join(", ") || "nothing"}`);
  }
  await project.close();
  process.exit(failed ? 1 : 0);
}
