import type { InferStandardSchemaOutput } from "@mastra/core/schema";

import type { MastraStepSchemas } from "./mastra-step-schemas.type.js";

/** Extracts the validated output type from a `BaseStep` subclass or Mastra `Step`. */
export type StepOutput<T extends MastraStepSchemas> = InferStandardSchemaOutput<
  T["outputSchema"]
>;
