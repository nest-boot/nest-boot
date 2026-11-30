import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";
import type { AnyWorkflow } from "@mastra/core/workflows";

/** Extracts the optional state type from a `BaseWorkflow` subclass or Mastra `Workflow`. */
export type WorkflowState<T extends AnyWorkflow> =
  NonNullable<T["stateSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["stateSchema"]>>
    : unknown;
