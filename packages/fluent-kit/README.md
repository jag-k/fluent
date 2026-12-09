# @jag-k/fluent-kit

The `l10n` CLI and bundler plugins for `@jag-k/fluent`. It extracts the texts your code passes to `t`, `msg` and `Localized` into a source FTL catalogue, writes a `.d.ts` that types `t.byId`, and checks every translation: missing, stale, unused, variables, plurals, and text left hardcoded in markup.

Under development and not yet published: APIs may change.

```sh
npm install -D @jag-k/fluent-kit
```

**Requirements.** The CLI runs on Node ≥ 22.18 (a `l10n.config.ts` loads through Node's type stripping) or on [Bun](https://bun.sh) (`bun --bun l10n`, which also resolves the tsconfig's `paths` aliases in `modules`). Input may be TypeScript or JavaScript (`.ts`, `.tsx`, `.js`, `.jsx` by default, and other extensions through explicit globs).

**Variable types** (for the `@vars` the translators see, the `.d.ts` of `t.byId`, and checks such as a plural on a string) come in two layers:

- **The expression's shape**, always: `number(x)`, `date(x)`, `list(xs)` (from `@jag-k/fluent` or your re-export), literals, template strings, `new Date()`, `.length`/`.size`, `Number()`, `Math.*`, `Date.now()`, string methods (`toFixed`, `join`…), arithmetic, `cond ? "a" : "b"`, `x as number`. Fast, no tooling; anything else (a plain variable, a call of your own) stays unknown.
- **TypeScript** (7.0.2 or later; 7.1's stable API, else 7.0's `unstable` one), when installed with a tsconfig: the real type of every value, imports and inference included. A JavaScript project without it is fine: the shapes and the FTL (a plural selector means a number) are used, quietly.

## Quickstart

Give your app a module with `t` and `msg` (see `@jag-k/fluent`), then write `l10n.config.ts` next to `package.json`:

```ts
import { code, defineConfig, types } from "@jag-k/fluent-kit";

export default defineConfig({
  sourceLocale: "en",
  locales: ["en", "ru"],
  catalogues: {
    app: {
      files: (locale) => `locales/${locale}/*.ftl`,
      generate: {
        // The code's texts are written here; this file belongs to the tool.
        "locales/en/app.ftl": [code({ include: ["src"], modules: { "./l10n": { t: ["t"], msg: ["msg"] } } })],
      },
      outputs: [types("types/l10n.d.ts")], // types t.byId; a build output, don't commit it
    },
  },
});
```

```sh
l10n extract     # writes locales/en/app.ftl and types/l10n.d.ts
# translate: locales/ru/app.ftl with the same ids
l10n stamp ru --all  # after reviewing all Russian translations
l10n check       # fails when something is missing, stale or broken
```

`modules` names the import specifier of your `t` module, as the code writes it (`"./l10n"`, `"@app/l10n"`). Any import that resolves to the same file also matches.

## Commands

| Command                                                  | What it does                                                                                                                                                                                                                       |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `l10n extract`                                           | Writes the generated catalogues and outputs from the code. `--check` writes nothing and exits 1 if anything would change; `--watch` keeps running (`--full` types every file on every run); `--no-types` skips the TypeScript API. |
| `l10n check`                                             | Checks that extraction is up to date, then checks every catalogue and translation.                                                                                                                                                 |
| `l10n types`                                             | Writes only the `.d.ts`, from the catalogues on disk. It is fast: run it before a typecheck on a fresh checkout.                                                                                                                   |
| `l10n stamp <locale> [id…]`                              | Records the current source above the reviewed translations. With no ids, prints how many stamps it will update and stamps the whole locale. Pass `--all` to explicitly request bulk stamping.                                      |
| `l10n prune [--dry-run]`                                 | Removes unused hand-written source messages and obsolete translations, including their attached comments. Prints the file, id and reason for each removal.                                                                         |
| `l10n setup-git`                                         | Sets up the Git merge driver for catalogues in the repository's local config (see [Merging catalogues](#merging-catalogues)). `--command=<cmd>` sets how Git runs `l10n`. Outside a Git repository it does nothing and exits 0.    |
| `l10n merge <base> <ours> <theirs> [marker-size] [path]` | The merge driver itself, run by Git. It reads no config.                                                                                                                                                                           |

For a selective stamp, pass message ids such as `l10n stamp ru greeting save-button`. Every requested id must have both a source and a translation in that locale. The command validates all ids before writing.

`l10n extract` refreshes source context (`@context`, `@note`, `@vars` and `@used`) on existing translations. It preserves translations, group headings, and the translators' own comments. When the source text changes under the same id, it adds `# l10n-todo` and keeps the old source snapshot. For an unstamped translation, it can detect a change when extraction replaces an existing generated source entry. Changes to context alone do not require review.

Once a translation has been reviewed against the new source, `l10n stamp <locale> <id>` refreshes its context and snapshot and clears its review marker. `l10n check` reports stale stamps even before running extraction. Use `l10n extract --check` to see which translation files an extraction would update.

`l10n prune --dry-run` previews the removals without writing files. Source pruning follows the `unused` check. Translations of source messages removed in the same run are obsolete too. Run `l10n extract` first if generated sources need updating.

Global options include `--config <path>`, `-h`/`--help` and `-v`/`--version`. The exit codes are 0 for success, 1 for problems and 2 for usage, config or Git errors.

### Merging catalogues

`@used` lists where the code uses each message as `file:line`, so any edit above a text changes it: two branches touching the same files conflict in every catalogue on those lines alone. Two ways out, which go together:

- `used: "file"` in the config lists each file once (`# @used: src/app.tsx, src/menu.tsx`), so moving code no longer changes the catalogues. Translations copy `@used` from the source as before. `used: "none"` drops `@used` altogether.
- The merge driver resolves a conflict whose sides differ only in `@used` lines: when the rest is the same on both sides it takes ours, when one side changed nothing else it takes the other side. Any other conflict stays, in your `merge.conflictStyle` (`diff3` and `zdiff3` keep the base).

To use the driver, mark the catalogues in `.gitattributes`:

```gitattributes
locales/**/*.ftl merge=l10n
```

and set it up in each clone from `package.json` (Git's config is not committed):

```json
{ "scripts": { "prepare": "l10n setup-git" } }
```

Chain it if `prepare` already runs something (`"lefthook install && l10n setup-git"`). It writes `merge.l10n.driver = node_modules/.bin/l10n merge %O %A %B %L %P`, the path relative to the top of the work tree (Git runs a driver from there), so it works in every work tree and in a package in a subfolder. Give `--command="bunx l10n"` or similar for another runner. Without `merge=l10n` in `.gitattributes`, it prints the line to add.

After a merge the driver resolved, `@used` may be stale (one side's lines won). The next `l10n extract` rewrites it from the merged code, and `l10n check` reports it as out of date until then.

The driver can't put the right lines there itself: Git merges each file on its own, and the merged code may not exist yet. To have them right after every merge, run `l10n extract` from Git's `post-merge` hook (after `git merge` and `git pull` without conflicts) and `post-rewrite` (after a rebase or `commit --amend`), then commit the catalogues it changed. With [lefthook](https://github.com/evilmartians/lefthook):

```yaml
post-merge:
  commands:
    l10n:
      run: npx l10n extract
post-rewrite:
  commands:
    l10n:
      run: npx l10n extract
```

A merge with conflicts runs no `post-merge`: run `l10n extract` before committing it. With `used: "file"` there are no lines to fix.

### Check output in Git hooks

- `l10n check --summary` gives warning totals by kind and file. Set `check.output: "summary"` for the same output by default.
- `l10n check --verbose` prints every warning. This is the default without a config override.
- `l10n check --changed` prints detailed warnings for FTL entries changed in the Git index compared with `HEAD`. An added entry or an edit to its value, attributes or attached comment counts. Warnings without an FTL entry use changes to their file. The remaining warnings share one summary line.
- `l10n check --changed=main` compares the working tree with `main`, including new unignored files. Use any Git ref that resolves to a commit.

Each mode reports all errors in full and exits 1 when there are errors. Warnings alone exit 0. The checks read the working tree in every mode. In a pre-commit hook, the index controls which warnings get detailed output.

### Terminal language

`l10n` ships English and Russian messages. Like Git, it reads the first nonempty value of `LC_ALL`, `LC_MESSAGES` and `LANG`. In a localized terminal, a colon-separated `LANGUAGE` list supplies language preferences. Set `LC_ALL=C` for English output in scripts. `POSIX` and `C.UTF-8` also select English.

Set `L10N_LOCALE_DIR` to a directory of additional Fluent catalogues named by language tag, such as `fr.ftl` or `pt-BR.ftl`. The first available preferred language is selected. Missing entries fall back to the English messages in the CLI's code. Use the installed `locales/en.ftl` as the translation template. Your project's configuration and translation locales are independent of the terminal language.

## Config

The config is `--config <path>`, or the first of `l10n.config.ts`, `.mts`, `.js` and `.mjs` (in this order) in the working directory; the others there are ignored with a warning. Paths in it are relative to its folder.

- `catalogues.<name>.files`: where a catalogue's FTL lives per locale. This is a function of the locale or a map, and globs are allowed.
- `generate`: a source-locale file mapped to what fills it, either `code(...)` or a custom source (`{ kind, read }`, for texts from a manifest or schemas). A message written there by hand is an error.
- `external`: FTL the catalogue uses but doesn't own, such as a shared glossary of terms.
- `outputs`: `types(file)`, or custom outputs (`{ kind, file, render }`).
- `used`: what `@used` lists: `"line"` (`file:line`, the default; no column), `"file"` (each file once, so moving code changes no catalogue; see [Merging catalogues](#merging-catalogues)) or `"none"` (no `@used`; translators lose where a text is used).
- `check`: levels (`off`, `warn` or `error`) for `missing`, `fallback`, `todo`, `stale`, `source`, `unused` and `hardcoded`. `check.output` controls the CLI's warning output. Set `catalogues.<name>.check.unused` to override the project level for a catalogue.
- `plugins`: project-wide checks of your own (`{ name, check(context) }`).
- `runtime`: what the browser runtime reads, `url` and extra `functions`.

`code({ include, exclude, modules, tsconfig, allow })`: `allow` lists text that may stay hardcoded in markup (brand names). In a translation, a line `# l10n-todo` marks a message to revisit, such as plural forms that need checking.

## Bundler plugins

The same work inside a build, for Vite, Rollup, Rolldown, webpack, Rspack, esbuild and Bun (one [unplugin](https://unplugin.unjs.io) factory). Like a formatter, it checks by default and writes only when asked:

```ts
// vite.config.ts
import fluent from "@jag-k/fluent-kit/vite"; // or /rollup, /rolldown, /webpack, /rspack, /esbuild, /bun

export default defineConfig(({ command }) => ({
  plugins: [fluent({ write: command === "serve" })], // keep the catalogues in step while developing
}));
```

- **Check** (`check: "error"`, the default). Each file's calls as the bundler loads it: a text that isn't a literal, an aliased `t`… at its file and line (in a Vite dev server, the error overlay until it's fixed). When a build ends, `l10n check`: the catalogues in step with the code, every translation. A one-shot build (production, CI) fails on errors; a dev server or a watch rebuild only reports them. `"warn"` never fails; `false` turns the checks off.
- **Write** (`write: true`; default `false`, so a CI or Docker build changes no file). The generated catalogues and the `.d.ts` are written at a build's start and shortly after a code file changes: `l10n extract` without a separate watch process. Typical: `write: command === "serve"` (Vite) or `write: !process.env.CI`.
- **Catalogues as modules.** `virtual:fluent/<catalogue>` gives each locale as its own lazily loaded chunk, the FTL files watched (an edited translation reloads):

  ```ts
  /// <reference types="@jag-k/fluent-kit/client" />
  import { l10nFrom } from "@jag-k/fluent";
  import { loadCatalogue, locales, sourceLocale } from "virtual:fluent/app";

  const l10n = l10nFrom(await loadCatalogue(navigator.language), { sourceLocale });
  ```

  `loadCatalogue` takes any tag the browser or a user gives: `ru-RU` gets `ru` (`localeFor` says which), an unknown locale the source locale's.

- **TypeScript stays open while the bundler watches** (a dev server, Rollup/Vite/webpack watch, an esbuild context): a rebuild re-types only the changed files, as `l10n extract -w` does. It is closed when the watcher, the server or the one-shot build ends.

Options: `config` (path, relative to `root`), `root` (default: Vite's root, else the working directory), `write` (default `false`), `check` (default `"error"`), `types` (TypeScript typing of variables when it is installed, default `true`; `false` is faster). Any other bundler unplugin supports: `import { unplugin } from "@jag-k/fluent-kit/unplugin"` (`unplugin.farm(…)`).

The CLI stays useful beside a plugin: `l10n stamp` after translating, `l10n check` in CI without a build.

## API

`@jag-k/fluent-kit` exports what a config imports: `defineConfig`, `code`, `types` and the config's types. A config is a layout (`@jag-k/fluent/layout`) plus the tooling's fields, so a server may read the same file at run time; `defineConfig` adds the files only `code()` fills to `fromCode`.

`@jag-k/fluent-kit/api` is the CLI's work as an API, what the plugins are built on. It is experimental: it may change in any release.

```ts
import { createProject } from "@jag-k/fluent-kit/api";

const project = await createProject({ cwd, config: "l10n.config.ts", types: false });
const { problems, changed } = await project.extract(); // l10n extract (extract(true): --check)
const issues = await project.check(); // l10n check
const { catalogue, files } = project.loadCatalogue("app", "ru"); // a LoadedCatalogue and the files it was read from
project.isCodeFile(path); // whether a code() source scans this file
await project.close(); // stops the TypeScript service
```

## License

MIT
