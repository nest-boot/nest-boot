import { BadRequestException } from "@nestjs/common";
import type { ZodError } from "zod";

import type { ZodValidationErrorResponse } from "../interfaces/zod-validation-error-response.interface.js";

/** A NestJS bad-request exception that retains the original Zod error. */
export class ZodValidationException extends BadRequestException {
  /**
   * Creates a validation exception.
   * @param zodError - The original Zod error
   */
  constructor(private readonly zodError: ZodError) {
    const response: ZodValidationErrorResponse = {
      statusCode: 400,
      message: "Validation failed",
      error: "Bad Request",
      validationErrors: zodError.issues.map((issue) => ({
        code: issue.code,
        field: issue.path.map((segment) =>
          typeof segment === "symbol" ? segment.toString() : segment,
        ),
        message: issue.message,
      })),
    };

    super(response);
  }

  /**
   * Returns the original Zod error for logging or custom exception filters.
   * @returns Underlying Zod validation error.
   */
  getZodError(): ZodError {
    return this.zodError;
  }
}
