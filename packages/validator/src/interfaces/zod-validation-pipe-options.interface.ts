import type { ZodValidationExceptionFactory } from "../types/zod-validation-exception-factory.type.js";

/** Options accepted by {@link ZodValidationPipe}. */
export interface ZodValidationPipeOptions {
  /** Overrides the default {@link ZodValidationException}. */
  createValidationException?: ZodValidationExceptionFactory;
}
