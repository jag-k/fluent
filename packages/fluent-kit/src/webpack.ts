/** The fluent-kit bundler plugin for webpack: see `./plugin.ts`. */
import { createWebpackPlugin } from "unplugin";
import { fluentPlugin } from "./plugin.js";

export type { FluentPluginOptions } from "./plugin.js";
export default createWebpackPlugin(fluentPlugin);
