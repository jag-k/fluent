# Contributing

## Setup

Node ≥ 22.18 and pnpm (the version in `packageManager`; `corepack enable` or `pnpm self-update`). Bun is optional: with it installed, the tests also run the CLI and the Bun plugin under Bun.

```sh
pnpm install
pnpm check           # oxfmt --check, oxlint, tsc, build, vitest
pnpm test:packages   # the packed packages, installed in fresh projects
```

## Hooks

`pnpm install` installs git hooks ([lefthook](https://lefthook.dev), `lefthook.yml`): before a commit, Oxfmt and `oxlint --fix` on the staged files (fixes are staged again) and the typecheck; before a push, `pnpm check`. Personal overrides: `lefthook-local.yml` (gitignored). For AI agents, `AGENTS.md` describes the repository and a Claude Code `Stop` hook runs the fast checks.

## Layout

- `packages/fluent`, `packages/fluent-kit`, `packages/fluent-hono`: `src/` (published, with source maps), `test/` (unit tests), `skills/` (agent skills), `README.md` (what users read on npm).
- `tests/`: checks across the packages: `skills.test.ts` (the skills' format, in `pnpm test`), `packages.test.ts` (`pnpm test:packages`).
- `scripts/build.ts`: the build (run with Node's type stripping).
- `.changeset/`: recorded changes waiting for a release, and the ledger of released ones.

## Build

`pnpm build` runs `tsc` per package, no bundler: `dist` mirrors `src` with declarations and source maps. Tests and the root typecheck read the sources through the `@jag-k/source` export condition, so they don't need a build.

## Tests

- `pnpm test`: the unit tests (Vitest), among them the bundler plugin built with Vite, esbuild and Bun (when installed) on a small project, and a Vite dev server re-extracting a changed file.
- `pnpm test:packages`: packs every package and installs each with npm into its own project outside the repository, with only what it needs beside it, then runs the READMEs' quickstarts: the runtime under Node; the CLI on a TypeScript project (extract, the generated `.d.ts` typing `t.byId`, check, stamp, the Vite plugin and `/client` types) and on plain JavaScript without TypeScript, and under Bun; the Hono binding; pnpm linking the agent skills.

The CLI uses its own Fluent toolchain. After editing a CLI message, run
`pnpm build` and `pnpm l10n extract`. This updates
`packages/fluent-kit/locales/en.ftl` with variable types from TypeScript.
Extraction also updates the translator's notes, variable types and code
locations for existing entries in `ru.ftl` and marks translations for review
when their source text changes. Use the source groups when adding entries.
Review the marked messages and stamp the reviewed ids with
`pnpm l10n stamp ru <id…>`. `pnpm check` checks these catalogues after
building the CLI.

## Style

`pnpm format` (Oxfmt), `pnpm lint` (Oxlint; warnings fail). Comments say why, not what.

## Changes and releases

Each package has its own version, bumped only when it changes; pnpm's own release tooling keeps them. `@jag-k/fluent-kit` depends on `@jag-k/fluent` by a range (`workspace:^`, published as `^x.y.z`) and `@jag-k/fluent-hono` takes it as a peer dependency (one copy in an app), so a patch of the runtime releases only the runtime. A bump that leaves such a range (a minor in 0.x) updates the range and releases the dependent too.

1. **With a change users will notice**, record it in the same pull request:

   ```sh
   pnpm change   # which packages, major/minor/patch, a summary
   ```

   It writes `.changeset/<random-name>.md` (the changesets format): the packages with their bump, then the summary, which becomes the changelog entry. Commit it. Write the summary for users: what changed for them, not how. Internal work (tests, CI, refactoring) needs none.

2. **To release**, on a clean `main`:

   ```sh
   pnpm version -r --dry-run   # the plan: which packages, to which version
   pnpm version -r             # applies it
   ```

   This bumps each package an intent names (and any whose range on it no longer fits), prepends a section to their `CHANGELOG.md`, removes the consumed intents and records them in `.changeset/ledger.yaml`. Commit all of it as the release (`Release @jag-k/fluent 0.2.2`, or `Release @jag-k/fluent 0.3.0, @jag-k/fluent-kit 0.3.0`) and merge it.

3. **Merging into `main` publishes:** CI checks on Node 22.18 and 24, then `pnpm -r publish` sends the packages in dependency order through npm trusted publishing (OIDC, no tokens) and skips a version already in the registry, so a rerun after a partial failure publishes the rest. A prerelease version (`1.0.0-beta.1`) goes to the `next` dist-tag.

The first publish of a new package is manual, because npm configures trusted publishing only for a package that exists:

```sh
pnpm build && pnpm -r publish --access public   # logged in to npm
npm trust github <package> --repo jag-k/fluent --file check.yml --allow-publish   # each package; npm ≥ 11.15, 2FA
```
