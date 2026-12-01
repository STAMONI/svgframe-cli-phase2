import type { PluginHost } from "./PluginHost";

/**
 * Mode A: Code-based assembly (Composition Root).
 * Wires optional Phase 2 plugins through the exact same PluginHost pipeline.
 */
export function assembleOptionalPluginsByCode(_host: PluginHost): void {
  // Optional Phase 2 plugins will be registered here in subsequent commits.
}
