import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";

import type { MastraStepSchemas } from "./mastra-step-schemas.type.js";

/** Extracts the optional request context type from a `BaseStep` subclass or Mastra `Step`. */
export type StepRequestContext<T extends MastraStepSchemas> =
  NonNullable<T["requestContextSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["requestContextSchema"]>>
    : unknown;
