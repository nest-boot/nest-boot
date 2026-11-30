import { BadRequestException } from "@nestjs/common";
import { RE2JS } from "re2js";

import type { CustomFieldType } from "../enums/custom-field-type.enum.js";
import { rules } from "../schemas/custom-field-validations.schema.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";
import { getCustomFieldScalar } from "./get-custom-field-scalar.util.js";

/**
 * Validates the constraints before persisting a definition.
 * @param type - Declared field type.
 * @param input - Submitted validation rules.
 * @param ownerTypes - Registered entity reference targets.
 * @returns Normalized rules for the definition.
 */
export function parseValidations(
  type: CustomFieldType,
  input: unknown,
  ownerTypes: string[],
): CustomFieldValidations {
  const parsed = rules.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException("Invalid custom field validations");
  }
  const v = parsed.data;
  const base = getCustomFieldScalar(type);
  if (
    ((v.min !== undefined || v.max !== undefined) &&
      !["integer", "decimal"].includes(base)) ||
    (v.min !== undefined && v.max !== undefined && v.min > v.max) ||
    (v.regex !== undefined && !["text", "textarea"].includes(base)) ||
    (v.options &&
      (base !== "text" ||
        new Set(v.options.map((o) => o.id)).size !== v.options.length)) ||
    (base === "entity_reference"
      ? !ownerTypes.includes(v.target_entity_type ?? "")
      : v.target_entity_type !== undefined)
  ) {
    throw new BadRequestException(
      "Validation rules do not match the field type",
    );
  }
  if (v.regex !== undefined) {
    try {
      RE2JS.compile(v.regex);
    } catch {
      throw new BadRequestException("Invalid custom field regular expression");
    }
  }
  return v;
}
