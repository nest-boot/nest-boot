import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";

import type { MastraToolSchemas } from "./mastra-tool-schemas.type.js";

/** Extracts the optional suspend payload type from a `BaseTool` subclass or Mastra `Tool`. */
export type ToolSuspend<T extends MastraToolSchemas> =
  NonNullable<T["suspendSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["suspendSchema"]>>
    : unknown;
