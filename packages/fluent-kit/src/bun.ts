/** The fluent-kit bundler plugin for bun: see `./plugin.ts`. */
import { createBunPlugin } from "unplugin";
import { fluentPlugin } from "./plugin.js";

export type { FluentPluginOptions } from "./plugin.js";
export default createBunPlugin(fluentPlugin);
