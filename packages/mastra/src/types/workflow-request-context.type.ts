import type {
  InferStandardSchemaOutput,
  StandardSchemaWithJSON,
} from "@mastra/core/schema";
import type { AnyWorkflow } from "@mastra/core/workflows";

/** Extracts the optional request context type from a `BaseWorkflow` subclass or Mastra `Workflow`. */
export type WorkflowRequestContext<T extends AnyWorkflow> =
  NonNullable<T["requestContextSchema"]> extends StandardSchemaWithJSON
    ? InferStandardSchemaOutput<NonNullable<T["requestContextSchema"]>>
    : unknown;
