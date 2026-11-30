import { BadRequestException } from "@nestjs/common";
import { RE2JS } from "re2js";

import type { CustomFieldType } from "../enums/custom-field-type.enum.js";
import { scalarSchemas } from "../schemas/custom-field-scalar.schema.js";
import { rules } from "../schemas/custom-field-validations.schema.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";
import { getCustomFieldScalar } from "./get-custom-field-scalar.util.js";

/**
 * Validates the constraints before persisting a definition.
 * @param type - Declared field type.
 * @param input - Submitted validation rules.
 * @returns Normalized rules for the definition.
 */
export function parseValidations(
  type: CustomFieldType,
  input: unknown,
): CustomFieldValidations {
  const parsed = rules.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException("Invalid custom field validations");
  }
  const v = parsed.data;
  const base = getCustomFieldScalar(type);
  if (
    [v.min, v.max].some(
      (bound) =>
        bound !== undefined &&
        ((base !== "integer" && base !== "decimal") ||
          !scalarSchemas[base].safeParse(bound).success),
    ) ||
    (v.min !== undefined && v.max !== undefined && v.min > v.max) ||
    (v.regex !== undefined && !["text", "textarea"].includes(base)) ||
    (v.options &&
      (base !== "text" ||
        new Set(v.options.map((o) => o.id)).size !== v.options.length))
  ) {
    throw new BadRequestException(
      "Validation rules do not match the field type",
    );
  }
  if (v.regex !== undefined) {
    if (v.options !== undefined) {
      throw new BadRequestException("options and regex are mutually exclusive");
    }
    try {
      RE2JS.compile(v.regex);
    } catch {
      throw new BadRequestException("Invalid custom field regular expression");
    }
  }
  return v;
}
