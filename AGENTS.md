# AGENTS.md

Guide for AI agents (and people) working in this repository. `CLAUDE.md` is a
symlink to this file.

## What this is

[Fluent](https://projectfluent.org) localization for TypeScript and JavaScript
with the source text in the code: `t("Hello, { $name }!")` is written in the
source language, its id is a hash of the text (or given), and the code's text
is the fallback when a translation lacks it. Translations are FTL files that
tooling keeps in step with the code.

Three npm packages, each released when it changes:

| Package                                       | Role                                                                                                |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `packages/fluent` → `@jag-k/fluent`           | Runtime. Browser, Node, Bun; no framework. `/layout`: where catalogues are, what a server reads.    |
| `packages/fluent-kit` → `@jag-k/fluent-kit`   | Tooling: the `l10n` CLI, the config (`defineConfig`), `/api`, bundler plugins. Node ≥ 22.18 or Bun. |
| `packages/fluent-hono` → `@jag-k/fluent-hono` | `hono/jsx` binding. One package per framework binding (React, Vue… would follow this one).          |

## Commands

```sh
pnpm install          # also installs the git hooks (lefthook, `prepare`)
pnpm check            # oxfmt --check, oxlint, tsc, build, unit tests: run before calling a change done
pnpm test             # unit tests (Vitest), ~2 s
pnpm test:packages    # packs every package, installs it in fresh projects outside the repo: run when exports, bins, package.json, the CLI or the plugins change
pnpm typecheck        # tsc over sources, tests, scripts (no build needed)
pnpm build            # tsc per package into dist/
pnpm format           # oxfmt (write); pnpm lint: oxlint (warnings fail)
pnpm changeset        # record a user-facing change (.changeset/*.md)
pnpm changeset status # the release plan: which packages, to which version
pnpm changeset version # release: bump the changed packages, write the changelogs
```

Node ≥ 22.18 runs `.ts` scripts directly (type stripping); Bun is optional
(the tests also run the CLI and the Bun plugin under it when installed).

## Hooks

- **pre-commit** (lefthook): Oxfmt and `oxlint --fix` on the staged files
  (fixes re-staged), then `pnpm typecheck`.
- **pre-push:** `pnpm check`.
- **Claude Code `Stop` hook** (`.claude/settings.json` → `scripts/agent-check.ts`
  → `lefthook run agent-check`): format, lint, typecheck and unit tests over
  the tree when the working tree has changes. A failure blocks the stop once
  with the output: fix it, don't work around it.
- Never skip hooks (`LEFTHOOK=0`, `--no-verify`). Personal overrides go in
  `lefthook-local.yml` (gitignored).

## Layout

```
packages/<pkg>/
  src/        published (with source maps); dist/ is tsc's mirror of it
  test/       unit tests, *.test.ts(x) (Vitest finds tests by name only)
  skills/     the agent skill the package ships (agentskills.io format)
  README.md   what users read on npm; CHANGELOG.md written by `pnpm changeset version`
tests/        cross-package: skills.test.ts (format, in `pnpm test`), packages.test.ts (`pnpm test:packages`)
scripts/      build.ts, agent-check.ts
.changeset/   recorded changes waiting for a release; config.json (Changesets)
```

### `@jag-k/fluent` (runtime)

- `l10n.ts` — `L10n`: one language, two bundles (the locale's FTL, then a
  source-language fallback holding the code's texts), `formatToParts` for
  markup. `translator.ts` — `createTranslator`/`t`, `L10nState` (switch in
  place). `message.ts` — `msg`, descriptors, attributes. `hash.ts` — ids
  from text. `vars.ts` — type-level parsing of FTL variables from literals
  (`t("{ $n }")` requires `{ n }`). `markup.ts` — named tags → parts.
  `intl.ts` — `number`/`date`/`list` and FTL functions. `load.ts` —
  `LoadedCatalogue`, inlining into a page, fetching another locale.
- `layout.ts` (`/layout`) — `Layout`/`defineLayout`, `resourcesFor`,
  `negotiate`, `runtimeOf`. Knows nothing of the tooling.
- `Catalogues` in `index.ts` is filled by declaration merging from the
  generated `.d.ts`: that is how `t.byId` is typed.

### `@jag-k/fluent-kit` (tooling)

- `config.ts` (root export) — `L10nConfig` = a layout + `generate`,
  `outputs`, `check`, `plugins`; `defineConfig` adds code-only files to
  `fromCode`.
- `project.ts` — `Project`: loads the config (`findConfig`), scans the
  sources, `extract`, `check`, `types`, `stamp`, `watch`, `loadCatalogue`,
  `isCodeFile`, `problemsIn`. `api.ts` (`/api`, experimental) —
  `createProject` and the internals.
- `scan.ts` — oxc parse of one file: the calls of the configured `t`/`msg`/
  `Localized`, their texts, args, problems, and `guessType` (a variable's
  type from the expression's shape). `types.ts` — `TypeOracle`: the
  TypeScript service (7.1's `typescript/async`, else 7.0's `unstable`
  path) types args when installed; the shape is the fallback.
- `catalogue.ts` — writing the source catalogue (comments `@used`, `@code`,
  `@vars`). `check.ts` — the translation checks and `stamp`. `uses.ts` —
  `t.byId` uses against the source. `ftl.ts` — FTL helpers over
  `@fluent/syntax`. `generate.ts` — the `.d.ts`. `files.ts` — globbing and
  resolving on Node (Bun's resolver under Bun). `log.ts` — `logCaught`.
- `cli.ts` — the `l10n` bin (exit 0 done, 1 problems, 2 usage/config).
- `plugin.ts` — the unplugin factory; `vite.ts`, `rollup.ts`… one line
  each; `unplugin.ts` for other bundlers; `client.d.ts` (package root) types
  `virtual:fluent/*`. Checks by default, writes with `write: true`; one-shot
  builds fail on errors, watch/dev only report; the project stays open while
  the bundler watches.

## Conventions

- **TypeScript**, strict (`noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`: an optional field that may be given
  `undefined` says `x?: T | undefined`). ESM only, `.js` in relative imports
  of `src` (NodeNext). Tests import `../src/x` or the package name (the
  `@jag-k/source` condition points it at the sources).
- **Style:** Oxfmt (print width 160) and Oxlint decide; don't fight them.
  Comments say why, not what; keep them short and in the code's terms.
- **No silent catch:** a caught error leaves a trace (`logCaught(where,
  error, level)` in the kit; `debug` for expected misses, printed with
  `L10N_DEBUG=1`), or is handled (rethrown, reported as a problem).
- **Dependencies** are deliberate: the runtime has two (`@fluent/bundle`,
  `@fluent/langneg`); anything heavy belongs to the kit, optional peers for
  what users may not have (TypeScript, bundlers via unplugin). Install
  scripts of dependencies stay off (`allowBuilds` in `pnpm-workspace.yaml`).
- **Tests** for behaviour, close to how it's used: a temporary project on
  disk for the kit, packed tarballs for anything a user installs. A bug fix
  comes with a test that fails without it.
- **Public surface:** a change to exports, options, CLI flags or messages is
  a change for users: update the package README, its skill
  (`skills/<name>/SKILL.md`) when agents need to know, and record it with
  `pnpm changeset`.
- **Commits:** subject in the imperative, sentence case, no period
  (`Check by default in the bundler plugin, write when asked`); a body of
  `- ` bullets when there's more than one thing. No `Co-Authored-By` or
  other trailers.

## Changes and releases

[Changesets](https://github.com/changesets/changesets) with the packages
`linked`: only the packages with changes are released, all at the next
version after the highest one of the three (kit 0.1.2, hono 0.1.1: a change
to hono releases hono 0.1.3). The others depend on `@jag-k/fluent` by a range
(`workspace:^`; a peer dependency of the Hono binding, so an app has one
copy), so a patch of the runtime doesn't release them. A user-facing change
gets `pnpm changeset` in the same commit or pull request (the summary is the
changelog entry: what changed for users). A release is `pnpm changeset
version` on a clean `main`, committed as `Release <package> x.y.z, …` (the
packages it bumps); merging it into `main`
publishes through CI (`pnpm -r publish`, npm trusted publishing, versions
already in the registry skipped). Details: `CONTRIBUTING.md`.

## Trying a change in a project before a release

After changing an export, an option or the CLI, try it where the packages
are used before releasing: `pnpm build`, then link the package into that
project (`pnpm link <path>/packages/<name>`, or `bun link` in the package
and `bun link @jag-k/<name>` there), run its checks and adapt it. Installing
again returns it to the registry version.
