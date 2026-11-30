import { z } from "zod";

import type { JsonValue } from "../types/json-value.type.js";
import { getDecimalParts } from "../utils/get-decimal-parts.util.js";
import { parseCustomFieldJson } from "../utils/parse-custom-field-json.util.js";
import { postgresStringSchema } from "./postgres-string.schema.js";

const utf8 = new TextEncoder();
const text = postgresStringSchema.refine(
  (value) => utf8.encode(value).length <= 64 * 1024,
);
/**
 * @param maxBytes - Maximum UTF-8 bytes before decoding.
 * @param schema - Validation for the decoded value.
 * @param listItems - Selects list parsing and preserves numeric tokens when requested.
 * @returns A schema for the submitted JSON text.
 */
function jsonText<T>(
  maxBytes: number,
  schema: z.ZodType<T>,
  listItems?: "scalar" | "number",
) {
  return z
    .string()
    .refine(
      (input) =>
        input.length <= maxBytes && utf8.encode(input).length <= maxBytes,
    )
    .transform<unknown>((input, ctx) =>
      parseCustomFieldJson(input, ctx, listItems),
    )
    .pipe(schema);
}

export const scalarSchemas = {
  text: text.refine((value) => !/[\r\n]/.test(value)),
  textarea: text,
  integer: z.int(),
  decimal: z
    .number()
    .gt(-1e13)
    .lt(1e13)
    .refine((value) => Number(value.toFixed(9)) === value),
  boolean: z.boolean(),
  date: z.iso.date(),
  datetime: z.iso.datetime({ offset: true }).pipe(text),
  url: postgresStringSchema
    .refine((value) => utf8.encode(value).length <= 2048)
    .pipe(z.url({ protocol: /^(https?|mailto|sms|tel)$/ })),
  money: z.strictObject({
    amount: z.string().regex(/^-?\d+(?:\.\d+)?$/),
    currency: z.string().regex(/^[A-Z]{3}$/),
  }),
  json: z.custom<JsonValue>().refine((value) => value !== null, {
    error: "Use null to clear a field",
  }),
};

/**
 * Applies the item count and encoded size limits to the whole list.
 * @param item - Schema enforcing each item's scalar limits.
 * @param listItems - Keep numeric tokens exact until item validation.
 * @returns The bounded list schema.
 */
function list<T extends z.ZodType>(
  item: T,
  listItems: "scalar" | "number" = "scalar",
) {
  return jsonText(2 * 1024 * 1024, z.array(item), listItems);
}

const integerText = z
  .string()
  .refine((value) => (getDecimalParts(value)?.exponent ?? -Infinity) >= 0)
  .transform(Number)
  .pipe(scalarSchemas.integer);
const decimalText = z
  .string()
  .refine((value) => (getDecimalParts(value)?.exponent ?? -Infinity) >= -9)
  .transform(Number)
  .pipe(scalarSchemas.decimal);

export const customFieldValueSchemas = {
  ...scalarSchemas,
  integer: integerText,
  decimal: decimalText,
  boolean: z.enum(["true", "false"]).transform((value) => value === "true"),
  money: jsonText(64 * 1024, scalarSchemas.money),
  json: jsonText(128 * 1024, scalarSchemas.json),
  text_list: list(scalarSchemas.text),
  integer_list: list(integerText, "number"),
  decimal_list: list(decimalText, "number"),
  date_list: list(scalarSchemas.date),
  datetime_list: list(scalarSchemas.datetime),
  url_list: list(scalarSchemas.url),
};
