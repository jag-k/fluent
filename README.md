# Fluent for TypeScript

[Fluent](https://projectfluent.org) localization with the source text in the code, plus tooling that extracts and checks it. Three packages, released together with one version:

| Package                                      | What it is                                                                                                                                                                                                                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@jag-k/fluent`](packages/fluent)           | The runtime: `t`, `msg`, `t.byId`, formatting, `Intl` helpers, switching the language in place. `@jag-k/fluent/layout` describes where the catalogues are. Works in browsers, Node and Bun.                                                                                             |
| [`@jag-k/fluent-kit`](packages/fluent-kit)   | The `l10n` CLI and its config (`defineConfig`): extract the code's texts into FTL, type `t.byId`, check translations. Plugins for Vite, Rollup, Rolldown, webpack, Rspack, esbuild and Bun do the same inside a build and serve the catalogues as modules. Runs on Node ≥ 22.18 or Bun. |
| [`@jag-k/fluent-hono`](packages/fluent-hono) | The `hono/jsx` binding: `Localized` and a provider. Hono is a peer dependency.                                                                                                                                                                                                          |

Under development: APIs may change before 1.0.

```ts
import { createTranslator, L10n } from "@jag-k/fluent";

const t = createTranslator(new L10n({ locale: "ru", sourceLocale: "en", resources: ["greeting = Привет, { $name }!"] }));
t({ id: "greeting", msg: "Hello, { $name }!" }, { name: "Ada" }); // "Привет, Ada!"
t("Not translated yet"); // the code's text
```

Each package's README has its quickstart.

## Agent skills

Each package ships an [agent skill](https://agentskills.io) for AI coding agents: `fluent-texts` (writing texts), `fluent-cli` (the CLI, the plugins, fixing what `l10n check` reports) and `fluent-hono` (`Localized`).

- **pnpm ≥ 12.11** links the skills of your dependencies into the project's agent folders (`.claude/skills`, `.agents/skills`, …) once you approve them with `pnpm approve`.
- **[`skills`](https://skills.sh)**: `npx skills add jag-k/fluent` installs them from this repository (`--skill fluent-texts` for one), or `npx skills experimental_sync` from the installed packages.
- Otherwise copy or link `node_modules/<package>/skills/<name>` into your agent's skills folder.

## Contributing

Development, tests and releases: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
