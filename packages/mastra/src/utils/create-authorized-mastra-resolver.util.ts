import type { RequestContext } from "@mastra/core/request-context";
import type { DynamicArgument } from "@mastra/core/types";

import { filterAuthorizedRecord } from "./filter-authorized-record.util.js";
import { normalizeAgentCapabilities } from "./normalize-agent-capabilities.util.js";

/**
 * Prepares a resolver for external discovery. Static lists are indexed once,
 * but even a static list must be authorized again for each caller.
 * @template T - Mastra instance with a stable ID.
 * @param input - Instances or a request-time selection callback.
 * @param kind - Primitive kind for duplicate ID diagnostics.
 * @returns A resolver that exposes only instances with explicit, satisfied authorization rules.
 */
export function createAuthorizedMastraResolver<T extends { id: string }>(
  input: DynamicArgument<readonly T[]>,
  kind: "tool" | "agent" | "workflow",
): (requestContext: RequestContext) => Promise<Record<string, T>> {
  const source = normalizeAgentCapabilities<Record<string, T>, T>(input, kind);
  return async (requestContext) => {
    const options = { requestContext };
    const record =
      typeof source === "function" ? await source(options) : source;
    return await filterAuthorizedRecord(record, options, {
      requireAuthorization: true,
    });
  };
}
