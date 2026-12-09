import type { InferPublicSchema, PublicSchema } from "@mastra/core/schema";
import type { Step, WorkflowConfig } from "@mastra/core/workflows";
import type { KebabCaseIdentifier } from "@nest-boot/common";

import type { InferOptionalSchema } from "./infer-optional-schema.type.js";
import type { WorkflowStaticKeys } from "./workflow-static-keys.type.js";

/** Static definition (`id`, `description`, and schemas) passed exclusively to `BaseWorkflow(definition)`. */
export type BaseWorkflowSchemas<
  TInputSchema extends PublicSchema,
  TOutputSchema extends PublicSchema,
  TStateSchema extends PublicSchema | undefined = undefined,
  TRequestContextSchema extends PublicSchema | undefined = undefined,
  TId extends string = never,
> = Omit<
  Pick<
    WorkflowConfig<
      string,
      InferOptionalSchema<TStateSchema>,
      InferPublicSchema<TInputSchema>,
      InferPublicSchema<TOutputSchema>,
      Step[],
      InferOptionalSchema<TRequestContextSchema>
    >,
    WorkflowStaticKeys
  >,
  "id"
> & {
  id?: TId & KebabCaseIdentifier<TId>;
  inputSchema: TInputSchema;
  outputSchema: TOutputSchema;
  stateSchema?: TStateSchema;
  requestContextSchema?: TRequestContextSchema;
};
