import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createTranslator, L10n, L10nState } from "@jag-k/fluent";
import { negotiate } from "@jag-k/fluent/layout";
import { logCaught } from "./log.js";

const sourceLocale = "en";
const state = new L10nState(new L10n({ locale: sourceLocale, sourceLocale }));
export const t = createTranslator(state);

function languageTag(locale: string): string | undefined {
  const name = locale.trim().split(/[.@]/, 1)[0]?.replaceAll("_", "-");
  if (!name) return undefined;
  if (/^(c|posix)$/i.test(name)) return sourceLocale;
  try {
    return Intl.getCanonicalLocales(name)[0];
  } catch (error) {
    logCaught(`fluent-kit/cli locale ${locale}`, error, "debug");
    return undefined;
  }
}

/** Like gettext's message locale, with the English texts in code as the default. */
export function localizeCli(env: NodeJS.ProcessEnv = process.env): void {
  const messages = env.LC_ALL || env.LC_MESSAGES || env.LANG || "C";
  if (/^(c|posix)(?:[.@]|$)/i.test(messages)) return;
  const requested = (env.LANGUAGE || messages)
    .split(":")
    .map(languageTag)
    .filter((locale) => locale !== undefined);
  if (!requested.length) return;

  const catalogues = new Map<string, string>();
  const bundled = fileURLToPath(new URL("../locales/", import.meta.url));
  const directories = env.L10N_LOCALE_DIR ? [bundled, env.L10N_LOCALE_DIR] : [bundled];
  for (const directory of directories) {
    for (const file of readdirSync(directory, { withFileTypes: true })) {
      if (!file.isFile() || !file.name.endsWith(".ftl")) continue;
      const locale = languageTag(file.name.slice(0, -4));
      if (locale && locale !== sourceLocale) catalogues.set(locale, join(directory, file.name));
    }
  }
  const locale = negotiate(requested, [sourceLocale, ...catalogues.keys()], sourceLocale);
  const path = catalogues.get(locale);
  if (path) {
    const resources = [readFileSync(path, "utf8")];
    state.set(new L10n({ locale, sourceLocale, resources, onError: (where, error) => logCaught(`fluent-kit/cli ${where}`, error) }));
  }
}
