import { MASTRA_TOOL_MARKER, Tool as MastraTool } from "@mastra/core/tools";

import type { AnyMastraTool } from "../types/any-mastra-tool.type.js";

/**
 * Checks whether an arbitrary value is a Mastra `Tool` instance.
 * @param value - Candidate object
 * @returns `true` when the value is a Mastra `Tool`
 */
export function isMastraToolInstance(value: unknown): value is AnyMastraTool {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return value instanceof MastraTool || MASTRA_TOOL_MARKER in value;
}
