/** The fluent-kit bundler plugin for rollup: see `./plugin.ts`. */
import { createRollupPlugin } from "unplugin";
import { fluentPlugin } from "./plugin.js";

export type { FluentPluginOptions } from "./plugin.js";
export default createRollupPlugin(fluentPlugin);
