/** The plugin for any bundler unplugin supports (`unplugin.farm`, `unplugin.rsbuild`…), and its factory to compose. */
import { createUnplugin } from "unplugin";
import { fluentPlugin } from "./plugin.js";

export { type FluentPluginOptions, fluentPlugin } from "./plugin.js";
export const unplugin = createUnplugin(fluentPlugin);
export default unplugin;
