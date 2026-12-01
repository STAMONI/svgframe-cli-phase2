import cmdDirPlugin from "../../plugins/cmd-dir";
import cmdStatsPlugin from "../../plugins/cmd-stats";
import shapeBoxPlugin from "../../plugins/shape-box";
import treeStarPlugin from "../../plugins/tree-star";
import type { PluginHost } from "./PluginHost";

/**
 * Mode A: Code-based assembly (Composition Root).
 * Wires optional Phase 2 plugins through the exact same PluginHost pipeline.
 */
export function assembleOptionalPluginsByCode(host: PluginHost): void {
  host.loadPlugin(cmdStatsPlugin);
  host.loadPlugin(cmdDirPlugin);
  host.loadPlugin(shapeBoxPlugin);
  host.loadPlugin(treeStarPlugin);
}
