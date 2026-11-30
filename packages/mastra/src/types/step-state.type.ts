import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";

import type { MastraStepSchemas } from "./mastra-step-schemas.type.js";

/** Extracts the optional workflow state type from a `BaseStep` subclass or Mastra `Step`. */
export type StepState<T extends MastraStepSchemas> =
  NonNullable<T["stateSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["stateSchema"]>>
    : unknown;
