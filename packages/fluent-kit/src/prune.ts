import { resolve } from "node:path";
import type { CatalogueFile } from "./check.js";
import { editFtl, ftl, parse } from "./ftl.js";

interface Catalogue {
  source: Array<CatalogueFile & { byHand: boolean }>;
  unused: boolean;
  translations: CatalogueFile[][];
}

export function planPrune(root: string, catalogues: Catalogue[], unusedEntries: Array<{ path: string; id: string }>, writable: (path: string) => boolean) {
  const files = new Map<string, { text: string; messages: ftl.Message[]; source: Set<Catalogue>; translations: Set<Catalogue> }>();
  const fileOf = ({ path, text }: CatalogueFile) => {
    const absolute = resolve(root, path);
    let file = files.get(absolute);
    if (!file) {
      file = { text, messages: parse(text).body.filter((entry) => entry instanceof ftl.Message), source: new Set(), translations: new Set() };
      files.set(absolute, file);
    }
    return file;
  };
  const sourceIds = new Map<Catalogue, Map<string, number>>();
  for (const catalogue of catalogues) {
    const counts = new Map<string, number>();
    const sources = new Set(catalogue.source.map(fileOf));
    for (const file of sources) {
      file.source.add(catalogue);
      for (const { id } of file.messages) counts.set(id.name, (counts.get(id.name) ?? 0) + 1);
    }
    sourceIds.set(catalogue, counts);
    for (const group of catalogue.translations) for (const translation of group) fileOf(translation).translations.add(catalogue);
  }

  const candidates = new Set(unusedEntries.map(({ path, id }) => `${resolve(root, path)}\0${id}`));
  const removedSource = new Set<ftl.Message>();
  for (const [path, file] of files) {
    if (!file.source.size || file.translations.size || !writable(path)) continue;
    for (const entry of file.messages) {
      const id = entry.id.name;
      if (!candidates.has(`${path}\0${id}`)) continue;
      if (![...file.source].every((catalogue) => catalogue.unused && sourceIds.get(catalogue)?.get(id) === 1)) continue;
      removedSource.add(entry);
      for (const catalogue of file.source) sourceIds.get(catalogue)?.delete(id);
    }
  }

  return [...files].flatMap(([path, file]) => {
    if (!writable(path)) return [];
    const unused: string[] = [];
    const obsolete: string[] = [];
    const edits = [];
    for (const entry of file.messages) {
      const id = entry.id.name;
      if (removedSource.has(entry)) unused.push(id);
      else if (!file.source.size && [...file.translations].every((catalogue) => !sourceIds.get(catalogue)?.has(id))) obsolete.push(id);
      else continue;
      const { start, end } = entry.span!;
      // Include the line break of the entry, keeping the surrounding notes and layout.
      const newline = /^[ \t]*(?:\r?\n|$)/.exec(file.text.slice(end))?.[0].length ?? 0;
      edits.push({ start, end: end + newline, text: "" });
    }
    return edits.length ? [{ path, text: editFtl(file.text, edits), unused, obsolete }] : [];
  });
}
