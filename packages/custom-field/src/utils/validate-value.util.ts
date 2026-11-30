import { BadRequestException } from "@nestjs/common";
import { RE2JS } from "re2js";
import { z } from "zod";

import type { CustomFieldType } from "../enums/custom-field-type.enum.js";
import { scalarSchemas } from "../schemas/custom-field-scalar.schema.js";
import type { CustomFieldValidations } from "../types/custom-field-validations.type.js";
import { getCustomFieldScalar } from "./get-custom-field-scalar.util.js";

/**
 * Checks a non-null field value before it enters the JSON document.
 * @param type - Declared field type.
 * @param rules - Validated field constraints.
 * @param value - Submitted scalar, list, or JSON value.
 */
export function validateValue(
  type: CustomFieldType,
  rules: CustomFieldValidations,
  value: z.core.util.JSONType,
): void {
  const base = getCustomFieldScalar(type);
  const schema = scalarSchemas[base];
  const list = type.endsWith("_list");
  if (!(list ? z.array(schema).max(256) : schema).safeParse(value).success) {
    throw new BadRequestException(`Invalid ${type} value`);
  }
  const pattern =
    rules.regex === undefined ? undefined : RE2JS.compile(rules.regex);
  for (const item of list && Array.isArray(value) ? value : [value]) {
    if (
      (typeof item === "number" &&
        ((rules.min !== undefined && item < rules.min) ||
          (rules.max !== undefined && item > rules.max))) ||
      (typeof item === "string" &&
        ((pattern && !pattern.matcher(item).find()) ||
          (rules.options &&
            !rules.options.some((option) => option.id === item))))
    ) {
      throw new BadRequestException(
        "Custom field value violates its definition",
      );
    }
  }
}
