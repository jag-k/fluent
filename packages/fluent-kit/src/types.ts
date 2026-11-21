import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { logCaught } from "./log.js";

/**
 * Variable types: the extractor asks TypeScript (its async service: 7.1's
 * `typescript/async`, else 7.0's `typescript/unstable/async`; the sync
 * client needs Node's internals and fails under Bun) for the type of
 * each value a call passes. number → plural-able, `Date` → date, string /
 * union of string literals → select (members kept); `any`, `unknown`,
 * `string | number`… → an error at the call (`count as number`,
 * `number(count, options)`).
 */
export type VarType = { kind: "number" } | { kind: "date" } | { kind: "string"; values?: string[] | undefined } | { kind: "list" } | { kind: "unknown" };

export function formatVarType(type: VarType): string {
  if (type.kind === "string" && type.values?.length) return type.values.map((value) => JSON.stringify(value)).join(" | ");
  return type.kind;
}

export function parseVarType(text: string): VarType {
  const trimmed = text.trim();
  if (trimmed === "number" || trimmed === "date" || trimmed === "list" || trimmed === "unknown" || trimmed === "string") return { kind: trimmed } as VarType;
  const values = [...trimmed.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => JSON.parse(`"${match[1]}"`) as string);
  return values.length ? { kind: "string", values } : { kind: "unknown" };
}

/** A type as `typeToString` prints it → our kind, or `undefined` when it can't be a Fluent variable. */
export function classify(printed: string): VarType | undefined {
  const parts = printed.split(/\s*\|\s*/).filter(Boolean);
  if (parts.every((part) => part === "number" || /^-?\d+(\.\d+)?$/.test(part)) || printed === "FluentNumber") return { kind: "number" };
  if (printed === "Date" || printed === "FluentDateTime") return { kind: "date" };
  if (printed === "FluentList") return { kind: "list" };
  if (printed === "string" || /^`.*`$/.test(printed)) return { kind: "string" };
  if (parts.every((part) => /^"(?:[^"\\]|\\.)*"$/.test(part))) return { kind: "string", values: parts.map((part) => JSON.parse(part) as string).toSorted() };
  if (parts.includes("string") && parts.every((part) => part === "string" || part.startsWith('"'))) return { kind: "string" };
  return undefined;
}

type TsNode = { pos: number; end: number; kind: number; getStart(sourceFile?: unknown): number; forEachChild<T>(visit: (node: TsNode) => T): T | undefined };
type FileChanges = { changed?: string[]; created?: string[]; deleted?: string[] };
/** TypeScript 7.1+ (`typescript/async`). */
type TsApi71 = {
  createSnapshot(params: { openProjects?: string[]; fileNotifications?: FileChanges }): Promise<{ getConfiguredProject(path: string): TsProject | undefined }>;
  close(): Promise<void>;
};
/** TypeScript 7.0 (`typescript/unstable/async`): the same service, older names. */
type TsApi70 = {
  updateSnapshot(params: { openProjects?: string[]; fileChanges?: FileChanges }): Promise<{ getProject(path: string): TsProject | undefined }>;
  close(): Promise<void>;
};
/** What the oracle needs, whichever version answers. */
type TsApi = {
  snapshot(params: { openProjects: string[]; changed?: string[] }): Promise<TsProject | undefined>;
  close(): Promise<void>;
};

/** The TypeScript service of the version installed: 7.1's stable API, else 7.0's `unstable` one. */
async function loadApi(cwd: string, tsconfig: string): Promise<TsApi> {
  let module: { API: new (options: { cwd: string }) => unknown };
  try {
    module = (await import("typescript/async")) as typeof module;
  } catch (error) {
    if ((error as { code?: string }).code !== "ERR_PACKAGE_PATH_NOT_EXPORTED" && (error as { code?: string }).code !== "ERR_MODULE_NOT_FOUND") throw error;
    // 7.0 has the service only under `unstable` (a missing `typescript` rethrows ERR_MODULE_NOT_FOUND from here).
    logCaught("fluent-kit/types typescript/async", error, "debug");
    // A variable: the installed version's types may not have this path.
    const unstable = "typescript/unstable/async";
    module = (await import(unstable)) as typeof module;
  }
  const api = new module.API({ cwd });
  if ("createSnapshot" in (api as object)) {
    const v71 = api as TsApi71;
    return {
      snapshot: async ({ openProjects, changed }) =>
        (await v71.createSnapshot({ openProjects, ...(changed ? { fileNotifications: { changed } } : {}) })).getConfiguredProject(tsconfig),
      close: () => v71.close(),
    };
  }
  const v70 = api as TsApi70;
  return {
    snapshot: async ({ openProjects, changed }) =>
      (await v70.updateSnapshot({ openProjects, ...(changed ? { fileChanges: { changed } } : {}) })).getProject(tsconfig),
    close: () => v70.close(),
  };
}
type TsProject = {
  program: { getSourceFile(file: string): Promise<(TsNode & { text?: string }) | undefined> };
  checker: {
    getTypeAtLocation(nodes: readonly TsNode[]): Promise<Array<{ isErrorType(): boolean }>>;
    typeToString(type: unknown, enclosing?: undefined, flags?: number): Promise<string>;
  };
};

/**
 * `TypeFormatFlags.NoTruncation | InTypeAlias`: the structure, not an alias's
 * name (`type Count = number` prints `number`, a union of literals its
 * members), never cut with `...`.
 */
const PRINT_FLAGS = 1 | 8388608;

/** One TypeScript project, kept open (for `--watch`). */
export class TypeOracle {
  private constructor(
    private readonly api: TsApi,
    private readonly tsconfig: string,
    private project: TsProject,
  ) {}

  /** `undefined` when TypeScript's API isn't there (an outside user): syntactic hints only. */
  static async open(root: string, tsconfig = "tsconfig.json", explicit = false): Promise<TypeOracle | undefined> {
    try {
      const path = resolve(root, tsconfig);
      const api = await loadApi(root, path);
      const project = await api.snapshot({ openProjects: [path] });
      if (!project) {
        // The service is a process of its own: don't leave it running.
        await api.close();
        throw new Error(`no project for ${path}`);
      }
      return new TypeOracle(api, path, project);
    } catch (error) {
      // No TypeScript installed, or no tsconfig where none was asked for: a JavaScript project, syntactic hints are the
      // expected way (debug). A tsconfig named in the config that can't be opened is worth a warning.
      const expected = (error as { code?: string }).code === "ERR_MODULE_NOT_FOUND" || (!explicit && !existsSync(resolve(root, tsconfig)));
      logCaught("fluent-kit/types open", error, expected ? "debug" : "warn");
      return undefined;
    }
  }

  /** Re-reads changed files. */
  async refresh(changed: string[]): Promise<void> {
    this.project = (await this.api.snapshot({ openProjects: [this.tsconfig], changed })) ?? this.project;
  }

  /** The printed types of the expressions at these spans (`undefined` where no node matches or the type is an error). */
  async typesAt(file: string, spans: ReadonlyArray<{ start: number; end: number }>): Promise<Array<string | undefined>> {
    if (!spans.length) return [];
    const source = await this.project.program.getSourceFile(file);
    if (!source) return spans.map(() => undefined);
    // The same span may be asked twice (a template that is also an argument): one node, every index gets its type.
    const keys = spans.map((span) => `${span.start}:${span.end}`);
    const unique = [...new Set(keys)];
    const wanted = new Map(unique.map((key, index) => [key, index]));
    const nodes: Array<TsNode | undefined> = unique.map(() => undefined);
    const first = Math.min(...spans.map((span) => span.start));
    const visit = (node: TsNode): undefined => {
      if (node.end < first) return undefined;
      const index = wanted.get(`${node.getStart(source)}:${node.end}`);
      if (index !== undefined && nodes[index] === undefined) nodes[index] = node;
      node.forEachChild(visit);
      return undefined;
    };
    source.forEachChild(visit);
    const present = nodes.filter((node): node is TsNode => node !== undefined);
    const types = present.length ? await this.project.checker.getTypeAtLocation(present) : [];
    const printed = await Promise.all(types.map((type) => (type.isErrorType() ? undefined : this.project.checker.typeToString(type, undefined, PRINT_FLAGS))));
    let next = 0;
    const byKey = nodes.map((node) => (node ? printed[next++] : undefined));
    return keys.map((key) => byKey[wanted.get(key) ?? -1]);
  }

  async close(): Promise<void> {
    await this.api.close();
  }
}
