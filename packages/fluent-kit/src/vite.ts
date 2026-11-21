/** The fluent-kit bundler plugin for vite: see `./plugin.ts`. */
import { createVitePlugin } from "unplugin";
import { fluentPlugin } from "./plugin.js";

export type { FluentPluginOptions } from "./plugin.js";
export default createVitePlugin(fluentPlugin);
