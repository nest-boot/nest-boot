import type {
  DefaultEngineType,
  Step,
  Workflow as MastraWorkflow,
} from "@mastra/core/workflows";

import type { BaseWorkflowLifecycleHooks } from "../interfaces/base-workflow-lifecycle-hooks.interface.js";
import type { BaseWorkflowOptions } from "./base-workflow-options.type.js";

/** Constructor type returned by the `BaseWorkflow(schemas)` class factory. */
export type BaseWorkflowConstructor<
  TInput,
  TOutput,
  TState = unknown,
  TRequestContext = unknown,
> = abstract new (
  options?: BaseWorkflowOptions,
) => MastraWorkflow<
  DefaultEngineType,
  Step[],
  string,
  TState,
  TInput,
  TOutput,
  TInput,
  TRequestContext,
  1
> &
  BaseWorkflowLifecycleHooks;
