/**
 * A formatted message as parts: text and named elements
 * (`Nothing found. <link>Open</link>` → `["Nothing found. ", { element: "link", children: ["Open"] }]`).
 * Only the names the code gives are elements; any other tag, an unclosed
 * one or a stray closing tag stays text. Framework-agnostic: each binding
 * maps parts to its own elements.
 */
export type Part = string | { element: string; children: Part[] };

const TAG = /<(\/?)([a-zA-Z][\w-]*)\s*(\/?)>/g;

/**
 * A placeholder for `<` inside variable values while formatting, so a value
 * (a viewer's name, a path) can't open an element; it's turned back into `<`
 * in the text parts.
 */
export const LT = "";

export function toParts(text: string, elements: ReadonlySet<string>): Part[] {
  const root: Part[] = [];
  const stack: Array<{ name: string; children: Part[]; openedAt: number; parent: Part[] }> = [];
  let current = root;
  let last = 0;
  const pushText = (value: string) => {
    if (!value) return;
    const prev = current.at(-1);
    if (typeof prev === "string") current[current.length - 1] = prev + value;
    else current.push(value);
  };
  for (const match of text.matchAll(TAG)) {
    const [whole, closing, name = "", selfClosing] = match;
    if (!elements.has(name)) continue;
    pushText(text.slice(last, match.index));
    last = match.index + whole.length;
    if (selfClosing) current.push({ element: name, children: [] });
    else if (!closing) {
      const children: Part[] = [];
      stack.push({ name, children, openedAt: match.index, parent: current });
      current = children;
    } else if (stack.at(-1)?.name === name) {
      const open = stack.pop();
      if (!open) continue;
      open.parent.push({ element: name, children: open.children });
      current = open.parent;
    } else pushText(whole);
  }
  pushText(text.slice(last));
  // Unclosed elements: their tag and content go back as text.
  while (stack.length) {
    const open = stack.pop();
    if (!open) break;
    current = open.parent;
    const tag = `<${open.name}>`;
    pushText(tag);
    for (const child of open.children) {
      if (typeof child === "string") pushText(child);
      else current.push(child);
    }
  }
  return restore(root);
}

function restore(parts: Part[]): Part[] {
  return parts.map((part) => (typeof part === "string" ? part.replaceAll(LT, "<") : { element: part.element, children: restore(part.children) }));
}
