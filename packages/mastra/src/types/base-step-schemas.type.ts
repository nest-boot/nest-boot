import type { PublicSchema } from "@mastra/core/schema";
import type { StepParams } from "@mastra/core/workflows";
import type { KebabCaseIdentifier } from "@nest-boot/common";

import type { StepStaticKeys } from "./step-static-keys.type.js";

/** Static definition (`id`, `description`, and schemas) passed exclusively to `BaseStep(definition)`. */
export type BaseStepSchemas<
  TInputSchema extends PublicSchema,
  TOutputSchema extends PublicSchema,
  TStateSchema extends PublicSchema | undefined = undefined,
  TResumeSchema extends PublicSchema | undefined = undefined,
  TSuspendSchema extends PublicSchema | undefined = undefined,
  TRequestContextSchema extends PublicSchema | undefined = undefined,
  TId extends string = never,
> = Omit<
  Pick<
    StepParams<
      string,
      TStateSchema,
      TInputSchema,
      TOutputSchema,
      TResumeSchema,
      TSuspendSchema,
      TRequestContextSchema
    >,
    StepStaticKeys
  >,
  "id"
> & {
  id?: TId & KebabCaseIdentifier<TId>;
};
