import { Tool as MastraTool } from "@mastra/core/tools";

import { BaseTool } from "../tools/base.tool.js";
import { isMastraToolInstance } from "./is-mastra-tool-instance.util.js";

const MASTRA_TOOL_OWN_KEYS = new Set([
  "id",
  "title",
  "description",
  "inputSchema",
  "outputSchema",
  "suspendSchema",
  "resumeSchema",
  "requestContextSchema",
  "execute",
  "renderOnly",
  "mastra",
  "requireApproval",
  "needsApprovalFn",
  "beforeApproval",
  "strict",
  "outputValidation",
  "providerOptions",
  "toModelOutput",
  "transform",
  "mcp",
  "onInputStart",
  "onInputDelta",
  "onInputAvailable",
  "onOutput",
  "inputExamples",
  "mcpMetadata",
  "background",
]);

/**
 * Marks non-Mastra own string properties on a class-based tool instance
 * (such as constructor-injected NestJS services) as non-enumerable so
 * Mastra's `{ ...tool }` serializers on admin/Studio endpoints (`/api/mastra/*`,
 * gated by `@GuardAuthorize("manage", Mastra)`) do not copy circular DI graphs.
 * @param tool - Candidate Mastra tool object
 */
export function concealToolInstanceDependencies(tool: unknown): void {
  if (
    !isMastraToolInstance(tool) ||
    (!(tool instanceof BaseTool) && tool.constructor === MastraTool)
  ) {
    return;
  }

  for (const key of Object.getOwnPropertyNames(tool)) {
    if (MASTRA_TOOL_OWN_KEYS.has(key)) {
      continue;
    }
    const descriptor = Object.getOwnPropertyDescriptor(tool, key);
    if (descriptor?.enumerable && descriptor.configurable !== false) {
      Object.defineProperty(tool, key, {
        ...descriptor,
        enumerable: false,
      });
    }
  }
}
