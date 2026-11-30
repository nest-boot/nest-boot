import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";

import type { MastraStepSchemas } from "./mastra-step-schemas.type.js";

/** Extracts the optional suspend payload type from a `BaseStep` subclass or Mastra `Step`. */
export type StepSuspend<T extends MastraStepSchemas> =
  NonNullable<T["suspendSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["suspendSchema"]>>
    : unknown;
