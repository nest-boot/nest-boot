import { BadRequestException } from "@nestjs/common";

import type { CustomFieldType } from "../enums/custom-field-type.enum.js";
import { customFieldValueSchemas } from "../schemas/custom-field-scalar.schema.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";
import { getCustomFieldRuleViolation } from "./get-custom-field-rule-violation.util.js";

/**
 * @param message - Client-facing explanation of the rejected value.
 * @param path - Location within the submitted field value.
 * @param code - Validation issue code.
 * @returns An HTTP 400 with structured details for the GraphQL exception filter.
 */
function valueError(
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

/**
 * Checks a non-null field value before it enters the JSON document.
 * @param type - Declared field type.
 * @param rules - Validated field constraints.
 * @param value - Submitted string representation.
 * @returns The validated value for storage.
 */
export function validateValue(
  type: CustomFieldType,
  rules: CustomFieldValidations,
  value: string,
) {
  const result = customFieldValueSchemas[type].safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path;
    const location = path?.length ? ` at ${JSON.stringify(path)}` : "";
    const detail = issue?.code === "custom" ? `: ${issue.message}` : "";
    throw valueError(
      `Invalid ${type} value${location}${detail}`,
      path,
      issue?.code,
    );
  }
  const violation = getCustomFieldRuleViolation(type, rules, result.data);
  if (violation) {
    throw valueError(
      `Custom field value violates its definition: ${violation}`,
    );
  }
  return result.data;
}
