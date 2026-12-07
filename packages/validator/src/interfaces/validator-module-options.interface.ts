import type { ZodValidationExceptionFactory } from "../types/zod-validation-exception-factory.type.js";

/** Configuration options for {@link ValidatorModule}. */
export interface ValidatorModuleOptions {
  /** Overrides the default {@link ZodValidationException}. */
  createValidationException?: ZodValidationExceptionFactory;
}
