/** The fluent-kit bundler plugin for rolldown: see `./plugin.ts`. */
import { createRolldownPlugin } from "unplugin";
import { fluentPlugin } from "./plugin.js";

export type { FluentPluginOptions } from "./plugin.js";
export default createRolldownPlugin(fluentPlugin);
