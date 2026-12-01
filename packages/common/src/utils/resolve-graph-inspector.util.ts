import { LazyModuleLoader } from "@nestjs/core";

import type { EnhancerCacheEntry } from "../interfaces/enhancer-cache-entry.interface.js";

interface GraphInspectorLike {
  enhancersMetadataCache?: EnhancerCacheEntry[];
  insertEnhancerMetadataCache?: (entry: EnhancerCacheEntry) => void;
}

/**
 * Resolves the active `GraphInspector` instance from Nest's `LazyModuleLoader` when
 * graph inspection (`snapshot: true`) is enabled.
 * @param lazyModuleLoader - Container lazy module loader
 * @returns Graph inspector instance, if present
 */
export function resolveGraphInspector(
  lazyModuleLoader: LazyModuleLoader,
): GraphInspectorLike | undefined {
  return (
    lazyModuleLoader as unknown as {
      instanceLoader?: { graphInspector?: GraphInspectorLike };
    }
  ).instanceLoader?.graphInspector;
}
