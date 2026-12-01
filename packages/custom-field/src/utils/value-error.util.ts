import { BadRequestException } from "@nestjs/common";

/**
 * @param message - Client-facing explanation of the rejected value.
 * @param path - Location within the submitted field value.
 * @param code - Validation issue code.
 * @returns An HTTP 400 with structured details for the GraphQL exception filter.
 */
export function valueError(
  message: string,
  path: PropertyKey[] = [],
  code = "custom",
) {
  return new BadRequestException({
    statusCode: 400,
    error: "Bad Request",
    message,
    validationErrors: [
      {
        code,
        field: path.map((key) => (typeof key === "symbol" ? String(key) : key)),
        message,
      },
    ],
  });
}
