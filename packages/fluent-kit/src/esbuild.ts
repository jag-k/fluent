/** The fluent-kit bundler plugin for esbuild: see `./plugin.ts`. */
import { createEsbuildPlugin } from "unplugin";
import { fluentPlugin } from "./plugin.js";

export type { FluentPluginOptions } from "./plugin.js";
export default createEsbuildPlugin(fluentPlugin);
