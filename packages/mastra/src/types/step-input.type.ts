import type { InferStandardSchemaOutput } from "@mastra/core/schema";

import type { MastraStepSchemas } from "./mastra-step-schemas.type.js";

/** Extracts the validated input type from a `BaseStep` subclass or Mastra `Step`. */
export type StepInput<T extends MastraStepSchemas> = InferStandardSchemaOutput<
  T["inputSchema"]
>;
