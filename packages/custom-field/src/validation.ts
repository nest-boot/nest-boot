import { BadRequestException } from "@nestjs/common";
import { RE2JS } from "re2js";
import { z } from "zod";

import type { CustomFieldType } from "./custom-field-type.js";

export const fieldKey = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/);
export const ownerName = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const rules = z.strictObject({
  required: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  regex: z.string().max(512).optional(),
  target_entity_type: ownerName.optional(),
  options: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(100),
        label: z.string().min(1).max(200),
        color: z.string().max(80).optional(),
      }),
    )
    .max(256)
    .optional(),
});
export type Validations = z.infer<typeof rules>;
export const changeSchema = z
  .strictObject({
    definitionId: z.uuid().nullish(),
    key: fieldKey.nullish(),
    value: z.json().nullable(),
  })
  .refine(
    (x) => Boolean(x.definitionId) !== Boolean(x.key),
    "Supply either key or definitionId",
  );
export const changesSchema = z.array(changeSchema);
export type CustomFieldChange = z.infer<typeof changeSchema>;

const scalarSchemas = {
  text: z.string().max(4096),
  textarea: z.string().max(65536),
  integer: z.int(),
  decimal: z.number(),
  boolean: z.boolean(),
  date: z.iso.date(),
  datetime: z.iso.datetime({ offset: true }),
  url: z.httpUrl(),
  entity_reference: z.uuid(),
  money: z.strictObject({
    amount: z.string().regex(/^-?\d+(?:\.\d+)?$/),
    currency: z.string().regex(/^[A-Z]{3}$/),
  }),
  json: z.json(),
};
/**
 * @param type - Custom field type, including list variants.
 * @returns The scalar type used to validate each value.
 */
function scalar(type: CustomFieldType) {
  return type.replace(/_list$/, "") as keyof typeof scalarSchemas;
}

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
): Validations {
  const parsed = rules.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException("Invalid custom field validations");
  }
  const v = parsed.data;
  const base = scalar(type);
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

/**
 * Checks a non-null field value before it enters the JSON document.
 * @param type - Declared field type.
 * @param rules - Validated field constraints.
 * @param value - Submitted scalar, list, or JSON value.
 */
export function validateValue(
  type: CustomFieldType,
  rules: Validations,
  value: z.core.util.JSONType,
): void {
  const base = scalar(type);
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
