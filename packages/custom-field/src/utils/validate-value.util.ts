import type { CustomFieldType } from "../enums/custom-field-type.enum.js";
import { customFieldValueSchemas } from "../schemas/custom-field-scalar.schema.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";
import { getCustomFieldRuleViolation } from "./get-custom-field-rule-violation.util.js";
import { valueError } from "./value-error.util.js";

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
