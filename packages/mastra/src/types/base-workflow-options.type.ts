import type { Step, WorkflowConfig } from "@mastra/core/workflows";

import type { WorkflowStaticKeys } from "./workflow-static-keys.type.js";

/** Runtime options passed exclusively to `super(options)` inside a `BaseWorkflow` subclass. */
export type BaseWorkflowOptions = Omit<
  WorkflowConfig<string, any, any, any, Step[], any>,
  WorkflowStaticKeys | "mastra" | "steps"
>;
