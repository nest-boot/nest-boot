import { BadRequestException } from "@nestjs/common";

import type { CustomFieldType } from "../enums/custom-field-type.enum.js";
import { customFieldValueSchemas } from "../schemas/custom-field-scalar.schema.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";
import type { JsonValue } from "../types/json-value.type.js";
import { getCustomFieldRuleViolation } from "./get-custom-field-rule-violation.util.js";

/**
 * Checks a non-null field value before it enters the JSON document.
 * @param type - Declared field type.
 * @param rules - Validated field constraints.
 * @param value - Submitted scalar, list, or JSON value.
 */
export function validateValue(
  type: CustomFieldType,
  rules: CustomFieldValidations,
  value: JsonValue,
): void {
  const result = customFieldValueSchemas[type].safeParse(value);
  if (!result.success) {
    const path = result.error.issues[0]?.path;
    const location = path?.length ? ` at ${JSON.stringify(path)}` : "";
    throw new BadRequestException(`Invalid ${type} value${location}`);
  }
  const violation = getCustomFieldRuleViolation(type, rules, value);
  if (violation) {
    throw new BadRequestException(
      `Custom field value violates its definition: ${violation}`,
    );
  }
}
