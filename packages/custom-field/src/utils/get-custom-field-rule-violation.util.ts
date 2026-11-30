import { RE2JS } from "re2js";

import type { customFieldValueSchemas } from "../schemas/custom-field-scalar.schema.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";
import type { JsonValue } from "../types/json-value.type.js";

/**
 * @param type - Field type used to distinguish list and JSON values.
 * @param rules - Constraints from the field definition.
 * @param value - Parsed field value, or undefined when omitted.
 * @returns The first violated rule, or null when the value satisfies the definition.
 */
export function getCustomFieldRuleViolation(
  type: keyof typeof customFieldValueSchemas,
  rules: CustomFieldValidations,
  value: JsonValue | undefined,
) {
  const list = type.endsWith("_list") && Array.isArray(value);
  if (
    rules.required &&
    (value == null ||
      ((type === "text" || type === "textarea") && value === "") ||
      (list && value.length === 0))
  ) {
    return "required";
  }
  if (
    value == null ||
    (rules.min === undefined &&
      rules.max === undefined &&
      rules.regex === undefined &&
      !rules.options)
  ) {
    return null;
  }
  const pattern =
    rules.regex === undefined ? undefined : RE2JS.compile(rules.regex);
  for (const item of list ? value : [value]) {
    if (typeof item === "number") {
      if (rules.min !== undefined && item < rules.min) {
        return "min";
      }
      if (rules.max !== undefined && item > rules.max) {
        return "max";
      }
    }
    if (typeof item === "string") {
      if (pattern && !pattern.matcher(item).find()) {
        return "regex";
      }
      if (
        rules.options &&
        !rules.options.some((option) => option.id === item)
      ) {
        return "options";
      }
    }
  }
  return null;
}
