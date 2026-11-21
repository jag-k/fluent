/**
 * Short stable hashes, the same in the browser, the server and the tools
 * (synchronous: no WebCrypto). cyrb53 (a 53-bit mix of two 32-bit lanes),
 * the first 8 base-36 digits (~41 bits): a collision is unlikely for a few
 * thousand messages, and `l10n extract` reports one if it happens.
 */
export function shortHash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const value = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return value.toString(36).padStart(11, "0").slice(0, 8);
}

/**
 * The code's text as it means: blanks at the edges dropped, the lines after
 * the first without their common indentation (a template literal or a JSX
 * attribute indented with the code). Ids and `@code` hash this, so
 * re-indenting the code changes neither.
 */
export function normalizeText(text: string): string {
  const lines = text.replace(/^\s*\n|\s+$/g, "").split("\n");
  const rest = lines.slice(1).filter((line) => line.trim());
  const indent = rest.length ? Math.min(...rest.map((line) => /^ */.exec(line)?.[0].length ?? 0)) : 0;
  return [lines[0]?.trim() ?? "", ...lines.slice(1).map((line) => (line.trim() ? line.slice(indent).trimEnd() : ""))].join("\n");
}

const ids = new Map<string, string>();

/** The id of a message without an explicit one: `m-<hash of the normalized text + context>`. */
export function messageId(text: string, context?: string): string {
  const normal = normalizeText(text);
  const key = context === undefined ? normal : `${normal}\u0004${context}`;
  let id = ids.get(key);
  if (id === undefined) {
    id = `m-${shortHash(key)}`;
    ids.set(key, id);
  }
  return id;
}
