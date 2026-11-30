import type { InferStandardSchemaOutput } from "@mastra/core/schema";
import type { AnyWorkflow } from "@mastra/core/workflows";

/** Extracts the validated input type from a `BaseWorkflow` subclass or Mastra `Workflow`. */
export type WorkflowInput<T extends AnyWorkflow> = InferStandardSchemaOutput<
  T["inputSchema"]
>;
