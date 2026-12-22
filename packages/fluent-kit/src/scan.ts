import { t } from "./cli-l10n.js";
import { dirname } from "node:path";
import { messageId, withAttributes } from "@jag-k/fluent";
import { parseSync } from "oxc-parser";
import type { ModuleNames } from "./config.js";
import { relativePath, resolveFrom } from "./files.js";
import { logCaught } from "./log.js";
import type { VarType } from "./types.js";

/**
 * What one source file defines: `t("…")`, `t({ id, msg, context, comment })`,
 * `msg(…)`, `<Localized text id context comment>` (the names the config
 * gives, imported from the modules it names). `t.byId`/`t.has` extract
 * nothing (the text lives in the catalogue): their ids are uses (`IdUse`),
 * typed later, for the id families and the source's completeness. A `// l10n: …` comment on the line(s) above (or
 * `{/* l10n: … *\/}` in JSX) is the translator's note.
 */
export interface Place {
  file: string;
  /** 0 when the place has no line (a generated text: see `at`). */
  line: number;
  /** Where inside the file, for a generated text (`settings.region.label`). */
  at?: string | undefined;
}

export interface Problem {
  level: "error" | "warn";
  where: string;
  message: string;
  /** Stable label for the CLI's warning summary. */
  kind?: string | undefined;
  /** FTL entry that determines whether a warning is shown by `check --changed`. */
  entry?: { path: string; id: string } | undefined;
}

/** A variable the call passes, with the span of its value (the TS API types it). */
export interface PassedArg {
  name: string;
  start: number;
  end: number;
  /** The type the expression's shape shows (`number(x)`, `3`, `x.length`, `` `…` ``): used when TypeScript isn't there. */
  guess?: VarType | undefined;
}

/** The local names of `number`/`date`/`list` (the `@jag-k/fluent` wrappers, or the app's re-exports of them). */
type Wrappers = ReadonlyMap<string, VarType>;

const WRAPPERS: Readonly<Record<string, VarType>> = { number: { kind: "number" }, date: { kind: "date" }, list: { kind: "list" } };
const NUMBER_CALLS = new Set(["Number", "parseInt", "parseFloat"]);
const STRING_METHODS = new Set([
  "toFixed",
  "toString",
  "toPrecision",
  "join",
  "toUpperCase",
  "toLowerCase",
  "trim",
  "trimStart",
  "trimEnd",
  "padStart",
  "padEnd",
  "repeat",
  "replace",
  "replaceAll",
  "toLocaleString",
  "toLocaleDateString",
  "toLocaleTimeString",
]);
const NUMBER_OPERATORS = new Set(["-", "*", "/", "%", "**", "|", "&", "^", "<<", ">>", ">>>"]);

const nameOf = (node: unknown): string | undefined => (isNode(node) && node.type === "Identifier" ? (node.name as string) : undefined);
const propertyOf = (node: Node): string | undefined => (node.computed ? undefined : nameOf(node.property));

/**
 * What an expression's shape alone says about its type, cheaply (no type checker): the wrappers, literals,
 * `new Date()`, `.length`/`.size`, `Number()`/`Math.*`/`Date.now()`, string methods, arithmetic, a choice of
 * string literals, `as number`. Anything else (a plain variable, a call of your own) is `undefined`: unknown.
 */
export function guessType(node: unknown, wrappers: Wrappers): VarType | undefined {
  if (!isNode(node)) return undefined;
  switch (node.type) {
    case "ParenthesizedExpression":
    case "TSNonNullExpression":
      return guessType(node.expression, wrappers);
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      const annotation = (node.typeAnnotation as Node | undefined)?.type;
      if (annotation === "TSNumberKeyword") return { kind: "number" };
      if (annotation === "TSStringKeyword") return { kind: "string" };
      return guessType(node.expression, wrappers);
    }
    case "Literal":
      return typeof node.value === "number" ? { kind: "number" } : typeof node.value === "string" ? { kind: "string" } : undefined;
    case "TemplateLiteral":
      return { kind: "string" };
    case "NewExpression":
      return nameOf(node.callee) === "Date" ? { kind: "date" } : undefined;
    case "UnaryExpression":
      return node.operator === "-" || node.operator === "+" || node.operator === "~" ? { kind: "number" } : undefined;
    case "BinaryExpression": {
      if (NUMBER_OPERATORS.has(node.operator as string)) return { kind: "number" };
      if (node.operator !== "+") return undefined;
      const left = guessType(node.left, wrappers);
      const right = guessType(node.right, wrappers);
      if (left?.kind === "string" || right?.kind === "string") return { kind: "string" };
      return left?.kind === "number" && right?.kind === "number" ? { kind: "number" } : undefined;
    }
    case "ConditionalExpression": {
      const yes = guessType(node.consequent, wrappers);
      const no = guessType(node.alternate, wrappers);
      if (!yes || !no || yes.kind !== no.kind) return undefined;
      const values = [stringOf(node.consequent as Node), stringOf(node.alternate as Node)];
      if (yes.kind === "string" && values.every((value) => value !== undefined)) return { kind: "string", values: [...new Set(values as string[])].toSorted() };
      return yes.kind === "string" ? { kind: "string" } : yes;
    }
    case "MemberExpression": {
      const property = propertyOf(node);
      return property === "length" || property === "size" ? { kind: "number" } : undefined;
    }
    case "CallExpression": {
      const callee = node.callee as Node;
      const name = nameOf(callee);
      if (name !== undefined) {
        const wrapper = wrappers.get(name);
        if (wrapper) return wrapper;
        if (NUMBER_CALLS.has(name)) return { kind: "number" };
        return name === "String" ? { kind: "string" } : undefined;
      }
      if (callee.type !== "MemberExpression") return undefined;
      const object = nameOf(callee.object);
      const method = propertyOf(callee);
      if (object === "Math" || (object === "Date" && method === "now")) return { kind: "number" };
      return method !== undefined && STRING_METHODS.has(method) ? { kind: "string" } : undefined;
    }
    default:
      return undefined;
  }
}

export interface Found {
  id: string;
  /** Whether the id was written (else generated from text + context). */
  explicit: boolean;
  /** The code's text (an FTL pattern). */
  text: string;
  context?: string | undefined;
  notes: string[];
  place: Place;
  /** What the call passes: names and spans; `undefined` when not an object literal (or `msg`, which passes nothing). */
  passed?: PassedArg[] | undefined;
  kind: "t" | "msg" | "Localized";
}

/**
 * An id `t.byId`/`t.has` asks for: the span of its argument (the TS API types
 * it: a union of literal ids, a template-literal family), the literal id when
 * written as one, the syntactic family of a template (`a-${string}`) for when
 * there are no types.
 */
export interface IdUse {
  place: Place;
  start: number;
  end: number;
  literal?: string | undefined;
  template?: string | undefined;
}

type Node = { type: string; start: number; end: number; [key: string]: unknown };
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as Node).type === "string";

/** Walks the tree; `depth` = how many functions enclose the node (0 = module level). */
function walk(node: unknown, visit: (node: Node, depth: number) => void, depth = 0): void {
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit, depth);
    return;
  }
  if (!isNode(node)) return;
  visit(node, depth);
  const inner = /Function|Method/.test(node.type) ? depth + 1 : depth;
  for (const [key, value] of Object.entries(node)) if (key !== "type" && typeof value === "object") walk(value, visit, inner);
}

/** A string literal or a template literal without expressions (JSX attribute values unwrapped). */
function stringOf(node: unknown): string | undefined {
  if (!isNode(node)) return undefined;
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  if (node.type === "TemplateLiteral" && (node.expressions as unknown[]).length === 0)
    return (node.quasis as Array<{ value: { cooked: string | null } }>)[0]?.value.cooked ?? undefined;
  if (node.type === "JSXExpressionContainer") return stringOf(node.expression);
  return undefined;
}

const keyName = (key: Node): string | undefined => (key.type === "Identifier" ? (key.name as string) : stringOf(key));

/** `{ a, b: x }`: names, value spans and what their shape says; `undefined` if not a plain object literal. */
function passedOf(node: unknown, wrappers: Wrappers): PassedArg[] | undefined {
  const object = isNode(node) && node.type === "JSXExpressionContainer" ? node.expression : node;
  if (!isNode(object) || object.type !== "ObjectExpression") return undefined;
  const out: PassedArg[] = [];
  for (const property of object.properties as Node[]) {
    if (property.type !== "Property" || property.computed) return undefined;
    const name = keyName(property.key as Node);
    const value = property.value as Node;
    if (name === undefined) return undefined;
    // `as` / `satisfies` wrappers: the TS API types the whole expression, keep its span.
    out.push({ name, start: value.start, end: value.end, guess: guessType(value, wrappers) });
  }
  return out;
}

/** `{ id, msg, context, comment }` with literal values (a non-literal `msg` is `undefined`). */
function descriptorOf(node: Node): { id?: string; msg?: string; msgDynamic: boolean; context?: string; comment?: string; ok: boolean } {
  const out: { id?: string; msg?: string; msgDynamic: boolean; context?: string; comment?: string; ok: boolean } = { msgDynamic: false, ok: true };
  let attributes: Record<string, string> | undefined;
  for (const property of node.properties as Node[]) {
    if (property.type !== "Property" || property.computed) return { ...out, ok: false };
    const name = keyName(property.key as Node);
    const value = stringOf(property.value);
    if (name === "msg") {
      if (value === undefined) out.msgDynamic = true;
      else out.msg = value;
    } else if (name === "id" || name === "context" || name === "comment") {
      if (value === undefined) return { ...out, ok: false };
      out[name] = value;
    } else if (name === "attributes") {
      // `attributes: { hint: "…" }`: literal names and texts, as the run time composes them (`withAttributes`).
      const object = property.value as Node;
      if (object.type !== "ObjectExpression") return { ...out, ok: false };
      attributes = {};
      for (const item of object.properties as Node[]) {
        const key = item.type === "Property" && !item.computed ? keyName(item.key as Node) : undefined;
        const text = item.type === "Property" ? stringOf(item.value) : undefined;
        if (key === undefined || text === undefined) return { ...out, ok: false };
        attributes[key] = text;
      }
    }
  }
  if (attributes && out.msg !== undefined) out.msg = withAttributes(out.msg, attributes);
  return out;
}

export function lineIndex(code: string): (offset: number) => number {
  const starts = [0];
  for (let index = 0; index < code.length; index++) if (code[index] === "\n") starts.push(index + 1);
  return (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if ((starts[mid] ?? 0) <= offset) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
}

export interface ScanResult {
  found: Found[];
  problems: Problem[];
  uses: IdUse[];
  /** Every string literal of the file: an id written anywhere (a map of ids) counts as used. */
  strings: string[];
  /** Spans of the templates shaped like an id (`` `admin__x-${kind}` ``): typed, their ids count as used wherever they're built. */
  templates: Array<{ start: number; end: number }>;
  /** Text people read written into the markup, not through `t`: JSX text, and text attributes (`title`, `aria-label`…). */
  hardcoded: Array<{ text: string; line: number }>;
}

/** Attributes whose value people read (or hear). */
const TEXT_ATTRIBUTES = new Set(["title", "alt", "placeholder", "label", "aria-label", "aria-description", "aria-placeholder", "aria-roledescription"]);
/** Elements whose content isn't prose. */
const NOT_PROSE = new Set(["code", "pre", "kbd", "samp", "script", "style"]);

/**
 * Hardcoded text in JSX: text with a letter in it, and string values of text
 * attributes (an expression is the code's business: `t()` there).
 */
function hardcodedOf(program: unknown, lineOf: (offset: number) => number): Array<{ text: string; line: number }> {
  const out: Array<{ text: string; line: number }> = [];
  const letter = /\p{L}/u;
  const visit = (node: unknown, prose: boolean): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item, prose);
      return;
    }
    if (!isNode(node)) return;
    if (node.type === "JSXElement") {
      const name = ((node.openingElement as Node).name as Node).name;
      const inside = prose && !(typeof name === "string" && NOT_PROSE.has(name));
      visit(node.openingElement, inside);
      visit(node.children, inside);
      return;
    }
    if (node.type === "JSXText") {
      const text = String(node.value).replace(/\s+/g, " ").trim();
      if (prose && letter.test(text)) out.push({ text, line: lineOf(node.start) });
      return;
    }
    if (node.type === "JSXAttribute") {
      const name = (node.name as Node).name;
      const value = node.value as Node | null;
      if (typeof name === "string" && TEXT_ATTRIBUTES.has(name) && value?.type === "Literal" && typeof value.value === "string" && letter.test(value.value))
        out.push({ text: value.value.trim(), line: lineOf(value.start) });
      return;
    }
    for (const [key, value] of Object.entries(node)) if (key !== "type" && typeof value === "object") visit(value, prose);
  };
  visit(program, true);
  return out;
}

/** A template literal as a TS template type, its expressions as `${string}`: `` `a-${x}` `` → `a-${string}`. */
function templateOf(node: Node): string | undefined {
  if (node.type !== "TemplateLiteral") return undefined;
  const quasis = (node.quasis as Array<{ value: { cooked: string | null } }>).map((quasi) => quasi.value.cooked ?? "");
  return quasis.join("${string}");
}

function stringsOf(program: unknown): { strings: string[]; templates: Array<{ start: number; end: number }> } {
  const strings: string[] = [];
  const templates: Array<{ start: number; end: number }> = [];
  walk(program, (node) => {
    if (node.type === "Literal" && typeof node.value === "string") strings.push(node.value);
    else if (node.type === "TemplateLiteral") {
      const parts = (node.quasis as Array<{ value: { cooked: string | null } }>).map((quasi) => quasi.value.cooked ?? "");
      if (parts.length === 1) strings.push(parts[0] ?? "");
      // Id-shaped: starts with a letter, only id characters around the expressions.
      else if (/^[a-zA-Z]/.test(parts[0] ?? "") && parts.every((part) => /^[\w.-]*$/.test(part))) templates.push({ start: node.start, end: node.end });
    }
  });
  return { strings, templates };
}

/** The file a specifier names from a file (an alias, a relative path, a package), or none. */
function resolved(specifier: string, from: string): string | undefined {
  try {
    return resolveFrom(specifier, dirname(from));
  } catch (error) {
    // Not resolvable from here (a type-only path, a missing package): matched by its text only.
    logCaught(`fluent-kit/scan resolve ${specifier}`, error, "debug");
    return undefined;
  }
}

/**
 * The names a configured module gives, for an import: by its specifier as
 * written (`@app/l10n`), or by the file it leads to (`./l10n` inside
 * `src/app` is the same module).
 */
function modulesOf(modules: Record<string, ModuleNames>, specifier: string, from: string): ModuleNames | undefined {
  if (modules[specifier]) return modules[specifier];
  const file = resolved(specifier, from);
  if (!file) return undefined;
  for (const [name, names] of Object.entries(modules)) if (resolved(name, from) === file) return names;
  return undefined;
}

/** Every message one file defines; problems where the call can't be read (dynamic ids, aliases, module-level `t`). */
export function scanFile(path: string, code: string, root: string, modules: Record<string, ModuleNames>): ScanResult {
  const file = relativePath(root, path);
  const problems: Problem[] = [];
  const { program, comments, errors } = parseSync(path, code);
  for (const error of errors)
    problems.push({ level: "error", where: file, message: t({ id: "scan-parse", msg: "parse: { $detail }" }, { detail: error.message }) });
  const lineOf = lineIndex(code);
  const notes = new Map<number, string[]>();
  for (const comment of comments) {
    const text = comment.value.trim().replace(/^\*\s*/, "");
    if (!text.startsWith("l10n:")) continue;
    const line = lineOf(comment.start);
    notes.set(line, [...(notes.get(line) ?? []), text.slice(5).trim()]);
  }
  // A note's lines: on the line(s) right above (a JSX comment `{/* l10n: … */}` too), or on the same line before the call.
  const noteAbove = (line: number) => {
    const out: string[] = [];
    for (let above = line - 1; notes.has(above); above--) out.unshift(...(notes.get(above) ?? []));
    return [...out, ...(notes.get(line) ?? [])];
  };

  const roles = new Map<string, "t" | "msg" | "Localized">();
  const wrappers = new Map<string, VarType>();
  walk(program, (node) => {
    if (node.type !== "ImportDeclaration") return;
    const specifierText = (node.source as { value: string }).value;
    const names = modulesOf(modules, specifierText, path);
    if (!names && specifierText !== "@jag-k/fluent") return;
    for (const specifier of node.specifiers as Node[]) {
      if (specifier.type !== "ImportSpecifier") continue;
      const imported = specifier.imported as Node;
      const name = keyName(imported);
      const local = (specifier.local as { name: string }).name;
      if (name && Object.hasOwn(WRAPPERS, name)) wrappers.set(local, WRAPPERS[name] as VarType);
      for (const role of ["t", "msg", "Localized"] as const) if (name && names?.[role]?.includes(name)) roles.set(local, role);
    }
  });
  const { strings, templates } = stringsOf(program);
  const hardcoded = hardcodedOf(program, lineOf);
  if (!roles.size) return { found: [], problems, uses: [], strings, templates, hardcoded };
  const uses: IdUse[] = [];

  const found: Found[] = [];
  const where = (node: Node) => `${file}:${lineOf(node.start)}`;
  const add = (
    node: Node,
    kind: Found["kind"],
    input: { id?: string | undefined; msg?: string | undefined; context?: string | undefined; comment?: string | undefined },
    passed: PassedArg[] | undefined,
  ) => {
    const line = lineOf(node.start);
    if (input.msg === undefined) return;
    found.push({
      id: input.id ?? messageId(input.msg, input.context),
      explicit: input.id !== undefined,
      text: input.msg,
      context: input.context,
      notes: [...noteAbove(line), ...(input.comment ? [input.comment] : [])],
      place: { file, line },
      passed,
      kind,
    });
  };
  /** Callee identifiers that are calls (`t(…)`) or `t.byId` (allowed uses of the name). */
  const allowed = new Set<Node>();

  walk(program, (node, depth) => {
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      if (callee.type === "MemberExpression" && (callee.object as Node).type === "Identifier" && roles.get((callee.object as Node).name as string) === "t") {
        allowed.add(callee.object as Node);
        const method = keyName(callee.property as Node);
        const [arg] = node.arguments as Node[];
        if ((method === "byId" || method === "has") && arg && !callee.computed)
          uses.push({ place: { file, line: lineOf(node.start) }, start: arg.start, end: arg.end, literal: stringOf(arg), template: templateOf(arg) });
        return; // t.byId: the text lives in the catalogue
      }
      if (callee.type !== "Identifier") return;
      const role = roles.get(callee.name as string);
      if (role !== "t" && role !== "msg") return;
      allowed.add(callee);
      if (role === "t" && depth === 0)
        problems.push({
          level: "warn",
          where: where(node),
          kind: "t() at module level",
          message: t({
            id: "scan-module-level",
            msg: "t() at module level won't follow a language switch: call it during render (msg() defines a text ahead)",
          }),
        });
      const [first, second] = node.arguments as Node[];
      if (!first) return;
      const passed = role === "t" ? (second ? passedOf(second, wrappers) : []) : undefined;
      // `t(cond ? "a" : { id, msg })`, `t(x ?? "a")`: every branch is a text of its own.
      const textOf = (arg: Node): void => {
        const branches = branchesOf(arg);
        if (branches) {
          for (const branch of branches) textOf(branch);
          return;
        }
        const text = stringOf(arg);
        if (text !== undefined) {
          add(node, role, { msg: text }, passed);
          return;
        }
        if (arg.type === "ObjectExpression") {
          const descriptor = descriptorOf(arg);
          if (!descriptor.ok) {
            problems.push({
              level: "error",
              where: where(node),
              message: t({ id: "scan-descriptor-literals", msg: "id, context, comment and attributes must be literals (no ids built at run time)" }),
            });
            return;
          }
          if (descriptor.msgDynamic) {
            if (descriptor.id === undefined)
              problems.push({
                level: "error",
                where: where(node),
                message: t({ id: "scan-text-explicit-id", msg: "a text that isn't a literal needs an explicit id (its text must be in the source catalogue)" }),
              });
            return; // treated as byId: the catalogue must have it
          }
          add(node, role, descriptor, passed);
          return;
        }
        if (role === "msg" || arg.type === "TemplateLiteral" || arg.type === "BinaryExpression")
          problems.push({
            level: "error",
            where: where(node),
            message: t({ id: "scan-literal-text", msg: "the text must be a literal (no ids built at run time): use msg() maps or t.byId for ids from data" }),
          });
        // t(message): a message defined ahead with msg(); nothing to extract here.
      };
      return textOf(first);
    } else if (node.type === "JSXOpeningElement") {
      const name = node.name as Node;
      if (name.type !== "JSXIdentifier" || roles.get(name.name as string) !== "Localized") return;
      allowed.add(name);
      const attributes = new Map(
        (node.attributes as Node[]).filter((item) => item.type === "JSXAttribute").map((item) => [(item.name as Node).name as string, item.value]),
      );
      const literal = (key: string) => (attributes.has(key) ? stringOf(attributes.get(key)) : undefined);
      for (const key of ["text", "id", "context", "comment"])
        if (attributes.has(key) && literal(key) === undefined)
          return problems.push({
            level: "error",
            where: where(node),
            message: t({ id: "scan-localized-literal", msg: "<Localized { $key }> must be a literal" }, { key }),
          });
      add(
        node,
        "Localized",
        { id: literal("id"), msg: literal("text"), context: literal("context"), comment: literal("comment") },
        attributes.has("args") ? passedOf(attributes.get("args"), wrappers) : [],
      );
    }
  });
  // The name used any other way (passed around, aliased): the extractor can't see those calls.
  for (const use of identifierUses(program, roles))
    if (!allowed.has(use))
      problems.push({
        level: "warn",
        where: where(use),
        kind: "translator used indirectly",
        message: t(
          { id: "scan-indirect-call", msg: "{ $name } not called directly (aliased or passed around): the extractor can't see its texts" },
          { name: use.name as string },
        ),
      });
  return { found, problems, uses, strings, templates, hardcoded };
}

/** The expressions an argument picks between (`a ? b : c`, `a ?? b`; parentheses and `as` see through), or none. */
function branchesOf(arg: Node): Node[] | undefined {
  if (arg.type === "ConditionalExpression") return [arg.consequent as Node, arg.alternate as Node];
  if (arg.type === "LogicalExpression") return [arg.left as Node, arg.right as Node];
  if (arg.type === "ParenthesizedExpression" || arg.type === "TSAsExpression" || arg.type === "TSSatisfiesExpression") return [arg.expression as Node];
  return undefined;
}

/** Identifier references to the imported names, outside their import declaration. */
function identifierUses(program: unknown, roles: Map<string, unknown>): Node[] {
  const out: Node[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!isNode(node) || node.type === "ImportDeclaration" || node.type === "JSXClosingElement") return;
    if ((node.type === "Identifier" || node.type === "JSXIdentifier") && roles.has(node.name as string)) out.push(node);
    for (const [key, value] of Object.entries(node)) {
      // A member's property name (`x.t`) and an object key (`{ t: 1 }`) aren't references.
      if (node.type === "MemberExpression" && key === "property" && !node.computed) continue;
      if (node.type === "Property" && key === "key" && !node.computed && !node.shorthand) continue;
      if (key !== "type" && typeof value === "object") visit(value);
    }
  };
  visit(program);
  return out;
}
