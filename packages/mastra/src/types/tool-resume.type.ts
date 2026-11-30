import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";

import type { MastraToolSchemas } from "./mastra-tool-schemas.type.js";

/** Extracts the optional resume payload type from a `BaseTool` subclass or Mastra `Tool`. */
export type ToolResume<T extends MastraToolSchemas> =
  NonNullable<T["resumeSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["resumeSchema"]>>
    : unknown;
