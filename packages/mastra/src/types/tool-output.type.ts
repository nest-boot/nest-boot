import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";

import type { MastraToolSchemas } from "./mastra-tool-schemas.type.js";

/** Extracts the validated output type from a `BaseTool` subclass or Mastra `Tool`. */
export type ToolOutput<T extends MastraToolSchemas> =
  NonNullable<T["outputSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["outputSchema"]>>
    : unknown;
