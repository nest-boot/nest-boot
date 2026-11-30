import type { InferStandardSchemaOutput } from "@mastra/core/schema";
import type { AnyWorkflow } from "@mastra/core/workflows";

/** Extracts the validated output type from a `BaseWorkflow` subclass or Mastra `Workflow`. */
export type WorkflowOutput<T extends AnyWorkflow> = InferStandardSchemaOutput<
  T["outputSchema"]
>;
