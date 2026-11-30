import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";

import type { MastraStepSchemas } from "./mastra-step-schemas.type.js";

/** Extracts the optional resume payload type from a `BaseStep` subclass or Mastra `Step`. */
export type StepResume<T extends MastraStepSchemas> =
  NonNullable<T["resumeSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["resumeSchema"]>>
    : unknown;
