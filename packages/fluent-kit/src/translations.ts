import { editFtl, ftl, parse, patternText, splitComment } from "./ftl.js";

/** First definition wins, as at run time. */
export function translationSources(texts: Iterable<string>): Map<string, ftl.Message> {
  const sources = new Map<string, ftl.Message>();
  for (const text of texts)
    for (const entry of parse(text).body) if (entry instanceof ftl.Message && !sources.has(entry.id.name)) sources.set(entry.id.name, entry);
  return sources;
}

const contextLine = /^# ?@(context|note|vars|used):/;
const todoLine = (line: string) => /^#\s*l10n-todo\s*$/.test(line);

function withSourceContext(original: ftl.Message, lines: string[]): string[] {
  const context = (original.comment?.content.split("\n") ?? []).map((line) => `# ${line}`).filter((line) => contextLine.test(line));
  return [...context, ...lines.filter((line) => !contextLine.test(line))];
}

function updateComments(
  text: string,
  sources: ReadonlyMap<string, ftl.Message>,
  update: (entry: ftl.Message, original: ftl.Message, lines: string[]) => string[] | undefined,
): string {
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  for (const entry of parse(text).body) {
    if (!(entry instanceof ftl.Message)) continue;
    const original = sources.get(entry.id.name);
    if (!original) continue;
    const start = entry.span!.start;
    const end = entry.id.span!.start;
    const previous = text.slice(start, end);
    const lines = previous ? previous.split(/\r?\n/).slice(0, -1) : [];
    const rewritten = update(entry, original, lines);
    if (!rewritten || (rewritten.length === lines.length && rewritten.every((line, index) => line === lines[index]))) continue;
    edits.push({ start, end, text: rewritten.length ? rewritten.join(newline) + newline : "" });
  }
  return editFtl(text, edits);
}

/** Refresh translator context and flag source changes while keeping the review snapshot. */
export function syncTranslation(
  sources: ReadonlyMap<string, ftl.Message>,
  previous: ReadonlyMap<string, ftl.Message>,
  translationText: string,
  sourceLocale: string,
): string {
  return updateComments(translationText, sources, (entry, original, lines) => {
    const { stamp, todo } = splitComment(entry.comment?.content, sourceLocale);
    const before = previous.get(entry.id.name);
    const reviewed = stamp.length ? stamp.join("\n") : before && patternText(before);
    const updated = !todo && reviewed !== undefined && reviewed !== patternText(original) ? [...lines, "# l10n-todo"] : lines;
    return withSourceContext(original, updated);
  });
}

/** Record the source text for reviewed translations and clear their review markers. */
export function planStamps(sourceText: string, translationText: string, sourceLocale: string, ids?: ReadonlySet<string>) {
  const found = new Set<string>();
  let count = 0;
  const prefix = `# ${sourceLocale}:`;
  const text = updateComments(translationText, translationSources([sourceText]), (entry, original, lines) => {
    const id = entry.id.name;
    if (ids && !ids.has(id)) return undefined;
    found.add(id);
    const { stamp, todo } = splitComment(entry.comment?.content, sourceLocale);
    const current = patternText(original);
    if (stamp.length && stamp.join("\n") === current) {
      if (todo) count++;
      return withSourceContext(
        original,
        lines.filter((line) => !todoLine(line)),
      );
    }
    count++;
    const notes = lines.filter((line) => !todoLine(line) && line.trimEnd() !== prefix && !line.startsWith(`${prefix} `));
    const snapshot = current.split("\n").map((line) => `${prefix} ${line}`.trimEnd());
    return withSourceContext(original, [...notes, ...snapshot]);
  });
  return { text, found, count };
}
