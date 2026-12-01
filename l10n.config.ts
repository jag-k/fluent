import { code, defineConfig } from "./packages/fluent-kit/src/config.ts";

export default defineConfig({
  sourceLocale: "en",
  locales: ["en", "ru"],
  catalogues: {
    cli: {
      files: (locale) => `packages/fluent-kit/locales/${locale}.ftl`,
      generate: {
        "packages/fluent-kit/locales/en.ftl": [code({ include: ["packages/fluent-kit/src"], modules: { "./cli-l10n.js": { t: ["t"] } } })],
      },
    },
  },
});
