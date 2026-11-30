import type { Tool as MastraTool } from "@mastra/core/tools";

import type { MastraToolSchemas } from "./mastra-tool-schemas.type.js";

/**
 * Extracts the optional request context type from a `BaseTool` subclass or Mastra `Tool`.
 * Infers from Tool's generic because PublicSchema also includes untyped JSON schemas.
 */
export type ToolRequestContext<T extends MastraToolSchemas> =
  T extends Omit<
    MastraTool<any, any, any, any, any, any, infer TRequestContext>,
    "execute"
  >
    ? TRequestContext
    : unknown;
