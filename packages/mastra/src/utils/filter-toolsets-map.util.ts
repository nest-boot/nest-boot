import { concealToolInstanceDependencies } from "./conceal-tool-instance-dependencies.util.js";
import { filterAuthorizedRecord } from "./filter-authorized-record.util.js";

/**
 * Filters a nested `toolsets` dictionary (`{ [toolsetName]: { [toolName]: tool } }`)
 * against `@MastraAuthorize(...)` metadata in the active `RequestContext`.
 * @param toolsets - Candidate `toolsets` map passed to `Agent` execution or `defaultOptions`
 * @param options - Discovery options (`{ requestContext }`)
 * @returns Filtered null-prototype `toolsets` dictionary
 */
export async function filterToolsetsMap(
  toolsets: Record<string, unknown>,
  options: unknown,
): Promise<Record<string, unknown>> {
  const filteredToolsets = Object.create(null) as Record<string, unknown>;
  for (const [toolsetName, toolset] of Object.entries(toolsets)) {
    Object.defineProperty(filteredToolsets, toolsetName, {
      value: await filterAuthorizedRecord(
        toolset,
        options,
        concealToolInstanceDependencies,
      ),
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return filteredToolsets;
}
