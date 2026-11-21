/** The fluent-kit bundler plugin for rspack: see `./plugin.ts`. */
import { createRspackPlugin } from "unplugin";
import { fluentPlugin } from "./plugin.js";

export type { FluentPluginOptions } from "./plugin.js";
export default createRspackPlugin(fluentPlugin);
