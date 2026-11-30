import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";

import type { MastraToolSchemas } from "./mastra-tool-schemas.type.js";

/** Extracts the validated input type from a `BaseTool` subclass or Mastra `Tool`. */
export type ToolInput<T extends MastraToolSchemas> =
  NonNullable<T["inputSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["inputSchema"]>>
    : unknown;
