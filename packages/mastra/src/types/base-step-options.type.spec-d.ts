import { expectTypeOf } from "vitest";
import { z } from "zod";

import { BaseStep } from "../steps/base.step.js";
import type { BaseStepOptions } from "./base-step-options.type.js";
import type { StepExecuteParams } from "./step-execute-params.type.js";
import type { StepInput } from "./step-input.type.js";
import type { StepOutput } from "./step-output.type.js";
import type { StepRequestContext } from "./step-request-context.type.js";
import type { StepResume } from "./step-resume.type.js";
import type { StepState } from "./step-state.type.js";
import type { StepSuspend } from "./step-suspend.type.js";

/**
 * Compile-time schema extraction contracts for `BaseStep` and `BaseStepOptions`.
 */
export function verifyStepTypeInference(): void {
  const inputSchema = z.object({ query: z.string() });
  const outputSchema = z.object({ count: z.number() });
  const stateSchema = z.object({ attempts: z.number() });
  const suspendSchema = z.object({ reason: z.string() });
  const resumeSchema = z.object({ approved: z.boolean() });
  const requestContextSchema = z.object({ tenantId: z.string() });

  class SearchStep extends BaseStep({
    id: "search-docs",
    inputSchema,
    outputSchema,
    stateSchema,
    resumeSchema,
    suspendSchema,
    requestContextSchema,
  }) {
    execute(params: StepExecuteParams<SearchStep>) {
      return Promise.resolve({ count: params.inputData.query.length });
    }
  }

  class InvalidStep extends BaseStep({
    // @ts-expect-error non-kebab-case step ids must be rejected by KebabCaseIdentifier
    id: "searchDocs",
    inputSchema,
    outputSchema,
  }) {
    execute(params: StepExecuteParams<InvalidStep>) {
      return Promise.resolve({ count: params.inputData.query.length });
    }
  }

  expectTypeOf<StepInput<InvalidStep>>().toEqualTypeOf<
    z.infer<typeof inputSchema>
  >();

  expectTypeOf<StepInput<SearchStep>>().toEqualTypeOf<
    z.infer<typeof inputSchema>
  >();
  expectTypeOf<StepOutput<SearchStep>>().toEqualTypeOf<
    z.infer<typeof outputSchema>
  >();
  expectTypeOf<StepState<SearchStep>>().toEqualTypeOf<
    z.infer<typeof stateSchema>
  >();
  expectTypeOf<StepResume<SearchStep>>().toEqualTypeOf<
    z.infer<typeof resumeSchema>
  >();
  expectTypeOf<StepSuspend<SearchStep>>().toEqualTypeOf<
    z.infer<typeof suspendSchema>
  >();
  expectTypeOf<StepRequestContext<SearchStep>>().toEqualTypeOf<
    z.infer<typeof requestContextSchema>
  >();
  expectTypeOf<BaseStepOptions>().not.toHaveProperty("id");
  expectTypeOf<BaseStepOptions>().not.toHaveProperty("description");
  expectTypeOf<BaseStepOptions>().not.toHaveProperty("inputSchema");
  expectTypeOf<BaseStepOptions>().not.toHaveProperty("outputSchema");
}
