import { z } from "zod";

import { findInvalidJsonString } from "../utils/find-invalid-json-string.util.js";
import { customFieldJsonSchema } from "./custom-field-json.schema.js";
import { postgresStringSchema } from "./postgres-string.schema.js";

const utf8 = new TextEncoder();
const text = postgresStringSchema.refine(
  (value) => utf8.encode(value).length <= 64 * 1024,
);
const serializedSize = (value: unknown) =>
  utf8.encode(JSON.stringify(value)).length;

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
  money: z
    .strictObject({
      amount: z.string().regex(/^-?\d+(?:\.\d+)?$/),
      currency: z.string().regex(/^[A-Z]{3}$/),
    })
    .refine((value) => serializedSize(value) <= 64 * 1024),
  json: customFieldJsonSchema
    .superRefine((value, ctx) => {
      const path = findInvalidJsonString(value);
      if (path) {
        ctx.addIssue({
          code: "custom",
          path,
          message: "Invalid PostgreSQL string",
        });
      }
    })
    .refine((value) => serializedSize(value) <= 128 * 1024),
};

/**
 * Applies the item count and encoded size limits to the whole list.
 * @param item - Schema enforcing each item's scalar limits.
 * @returns The bounded list schema.
 */
function list<T extends z.ZodType>(item: T) {
  return z
    .array(item)
    .max(128)
    .refine((value) => serializedSize(value) <= 2 * 1024 * 1024);
}

export const customFieldValueSchemas = {
  ...scalarSchemas,
  text_list: list(scalarSchemas.text),
  integer_list: list(scalarSchemas.integer),
  decimal_list: list(scalarSchemas.decimal),
  date_list: list(scalarSchemas.date),
  datetime_list: list(scalarSchemas.datetime),
  url_list: list(scalarSchemas.url),
};
