import type { ArgumentMetadata } from "@nestjs/common";
import type { ZodError } from "zod";

/** Creates the exception thrown when a decorated DTO fails validation. */
export type ZodValidationExceptionFactory = (
  error: ZodError,
  metadata: ArgumentMetadata,
) => Error;
