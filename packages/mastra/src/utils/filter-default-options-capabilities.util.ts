import { concealToolInstanceDependencies } from "./conceal-tool-instance-dependencies.util.js";
import { filterAuthorizedRecord } from "./filter-authorized-record.util.js";
import { filterToolsetsMap } from "./filter-toolsets-map.util.js";

/**
 * Filters `toolsets` and `clientTools` declared inside `Agent.getDefaultOptions()`
 * (including `Agent.network()`, which reads `defaultOptions.clientTools` directly),
 * leaving `defaultOptions` without `toolsets`/`clientTools` untouched and synchronous.
 * @param defaultOptions - Raw result of `agent.getDefaultOptions(...)`
 * @param discoveryOptions - Discovery options (`{ requestContext }`)
 * @returns Unchanged `defaultOptions`, or a `Promise` resolving to a filtered copy
 */
export function filterDefaultOptionsCapabilities(
  defaultOptions: unknown,
  discoveryOptions: unknown,
): unknown {
  if (typeof defaultOptions !== "object" || defaultOptions === null) {
    return defaultOptions;
  }

  const record = defaultOptions as Record<string, unknown>;
  const hasToolsets =
    typeof record.toolsets === "object" && record.toolsets !== null;
  const hasClientTools =
    typeof record.clientTools === "object" && record.clientTools !== null;
  if (!hasToolsets && !hasClientTools) {
    return defaultOptions;
  }

  return (async () => {
    const copy: Record<string, unknown> = { ...record };
    if (hasToolsets) {
      copy.toolsets = await filterToolsetsMap(
        record.toolsets as Record<string, unknown>,
        discoveryOptions,
      );
    }
    if (hasClientTools) {
      copy.clientTools = await filterAuthorizedRecord(
        record.clientTools,
        discoveryOptions,
        { onAuthorizedEntry: concealToolInstanceDependencies },
      );
    }
    return copy;
  })();
}
