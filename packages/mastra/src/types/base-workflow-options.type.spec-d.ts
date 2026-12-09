import { expectTypeOf } from "vitest";
import { z } from "zod";

import { BaseWorkflow } from "../workflows/base.workflow.js";
import type { BaseWorkflowOptions } from "./base-workflow-options.type.js";
import type { WorkflowInput } from "./workflow-input.type.js";
import type { WorkflowOutput } from "./workflow-output.type.js";
import type { WorkflowRequestContext } from "./workflow-request-context.type.js";
import type { WorkflowState } from "./workflow-state.type.js";

/**
 * Compile-time schema extraction contracts for `BaseWorkflow` and `BaseWorkflowOptions`.
 */
export function verifyWorkflowTypeInference(): void {
  const inputSchema = z.object({ query: z.string() });
  const outputSchema = z.object({ count: z.number() });
  const stateSchema = z.object({ attempts: z.number() });
  const requestContextSchema = z.object({ tenantId: z.string() });

  class SearchWorkflow extends BaseWorkflow({
    id: "search-docs",
    inputSchema,
    outputSchema,
    stateSchema,
    requestContextSchema,
  }) {}

  class InvalidWorkflow extends BaseWorkflow({
    // @ts-expect-error non-kebab-case workflow ids must be rejected by KebabCaseIdentifier
    id: "search_docs",
    inputSchema,
    outputSchema,
  }) {}

  expectTypeOf<WorkflowInput<InvalidWorkflow>>().toEqualTypeOf<
    z.infer<typeof inputSchema>
  >();

  expectTypeOf<WorkflowInput<SearchWorkflow>>().toEqualTypeOf<
    z.infer<typeof inputSchema>
  >();
  expectTypeOf<WorkflowOutput<SearchWorkflow>>().toEqualTypeOf<
    z.infer<typeof outputSchema>
  >();
  expectTypeOf<WorkflowState<SearchWorkflow>>().toEqualTypeOf<
    z.infer<typeof stateSchema>
  >();
  expectTypeOf<WorkflowRequestContext<SearchWorkflow>>().toEqualTypeOf<
    z.infer<typeof requestContextSchema>
  >();
  expectTypeOf<BaseWorkflowOptions>().not.toHaveProperty("id");
  expectTypeOf<BaseWorkflowOptions>().not.toHaveProperty("description");
  expectTypeOf<BaseWorkflowOptions>().not.toHaveProperty("inputSchema");
  expectTypeOf<BaseWorkflowOptions>().not.toHaveProperty("outputSchema");
}
