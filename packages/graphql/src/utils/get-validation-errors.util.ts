import { isRecord } from "./is-record.util.js";

interface GraphQLValidationError {
  code: string;
  field: (string | number)[];
  message: string;
}

/**
 * Returns normalized validation details, or undefined when unavailable.
 * @param response - HTTP response to inspect or update.
 * @returns Normalized validation details, or undefined when unavailable.
 */
export function getValidationErrors(
  response: unknown,
): GraphQLValidationError[] | undefined {
  if (!isRecord(response) || !Array.isArray(response.validationErrors)) {
    return undefined;
  }

  const validationErrors: GraphQLValidationError[] = [];

  for (const validationError of response.validationErrors) {
    if (
      !isRecord(validationError) ||
      typeof validationError.code !== "string" ||
      typeof validationError.message !== "string" ||
      !Array.isArray(validationError.field) ||
      !validationError.field.every(
        (segment) => typeof segment === "string" || typeof segment === "number",
      )
    ) {
      return undefined;
    }

    validationErrors.push({
      code: validationError.code,
      field: [...validationError.field],
      message: validationError.message,
    });
  }

  return validationErrors.length > 0 ? validationErrors : undefined;
}
