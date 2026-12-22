import { globSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, join, matchesGlob, relative, resolve } from "node:path";

/** A path with `/` whatever the system: what catalogues, problems and globs hold is the same on Windows. */
export const slashed = (path: string): string => path.replaceAll("\\", "/");

/** The way from a folder to a file, `/`-separated. */
export const relativePath = (from: string, to: string): string => slashed(relative(from, to));

/** Files matching a glob under `cwd` (paths relative to it, `/`-separated, sorted). */
export function globFiles(pattern: string, cwd: string): string[] {
  return globSync(pattern, { cwd, withFileTypes: false })
    .filter((path) => statSync(join(cwd, path), { throwIfNoEntry: false })?.isFile())
    .map(slashed)
    .toSorted();
}

/** Whether a relative path matches a glob. */
export const matchGlob = (pattern: string, path: string): boolean => matchesGlob(path, pattern);

/** Extensions tried for a relative specifier written without one, in the order TypeScript does. */
const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".d.ts", ".js", ".jsx", ".mjs", ".cjs"];
/** `./x.js` in TypeScript source names `./x.ts`. */
const SOURCE_OF: Record<string, string[]> = { ".js": [".ts", ".tsx"], ".jsx": [".tsx"], ".mjs": [".mts"], ".cjs": [".cts"] };

const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() === true;

function probe(path: string): string | undefined {
  if (isFile(path)) return path;
  const ext = /\.[cm]?jsx?$/.exec(path)?.[0];
  if (ext)
    for (const source of SOURCE_OF[ext] ?? []) {
      const candidate = path.slice(0, -ext.length) + source;
      if (isFile(candidate)) return candidate;
    }
  for (const candidate of [...EXTENSIONS.map((e) => path + e), ...EXTENSIONS.map((e) => join(path, `index${e}`))]) if (isFile(candidate)) return candidate;
  return undefined;
}

type BunResolver = { resolveSync(specifier: string, from: string): string };

/**
 * The file a specifier names from a folder: a relative or absolute path (with
 * TypeScript's extension rules), else a package. Under Bun its resolver is
 * used, which also knows the tsconfig's `paths` aliases. Throws when nothing
 * is found.
 */
export function resolveFrom(specifier: string, dir: string): string {
  const bun = (globalThis as { Bun?: BunResolver }).Bun;
  if (bun) return bun.resolveSync(specifier, dir);
  if (specifier.startsWith(".") || isAbsolute(specifier)) {
    const found = probe(resolve(dir, specifier));
    if (!found) throw new Error(`cannot resolve ${specifier} from ${dir}`);
    return found;
  }
  return createRequire(join(dir, "noop.js")).resolve(specifier);
}
