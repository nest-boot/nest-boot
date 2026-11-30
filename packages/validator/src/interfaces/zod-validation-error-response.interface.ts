import type { ZodValidationError } from "./zod-validation-error.interface.js";

/** HTTP response body produced by {@link ZodValidationException}. */
export interface ZodValidationErrorResponse {
  /** HTTP status code. */
  statusCode: 400;
  /** Stable summary suitable for clients. */
  message: "Validation failed";
  /** NestJS error label. */
  error: "Bad Request";
  /** Sanitized field errors without rejected input values. */
  validationErrors: ZodValidationError[];
}
