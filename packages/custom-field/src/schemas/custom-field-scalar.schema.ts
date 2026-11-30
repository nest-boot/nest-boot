import { z } from "zod";

import type { JsonValue } from "../types/json-value.type.js";
import { prepareJsonValue } from "../utils/prepare-json-value.util.js";
import { postgresStringSchema } from "./postgres-string.schema.js";

const utf8 = new TextEncoder();
const text = postgresStringSchema.refine(
  (value) => utf8.encode(value).length <= 64 * 1024,
);
/**
 * @param maxBytes - Maximum UTF-8 bytes before decoding.
 * @param schema - Validation for the decoded value.
 * @returns A schema for the submitted JSON text.
 */
function jsonText<T>(maxBytes: number, schema: z.ZodType<T>) {
  return z
    .string()
    .refine(
      (input) =>
        input.length <= maxBytes && utf8.encode(input).length <= maxBytes,
    )
    .pipe(
      z.preprocess((input: string, ctx) => {
        try {
          return JSON.parse(input) as unknown;
        } catch {
          ctx.addIssue({ code: "custom", message: "Invalid JSON" });
          return z.NEVER;
        }
      }, schema),
    );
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
  json: z.custom<JsonValue>().superRefine((value, ctx) => {
    if (value === null) {
      ctx.addIssue({ code: "custom", message: "Use null to clear a field" });
      return;
    }
    const path = prepareJsonValue(value);
    if (path) {
      ctx.addIssue({
        code: "custom",
        path,
        message: "Invalid PostgreSQL JSON value",
      });
    }
  }),
};

/**
 * Applies the item count and encoded size limits to the whole list.
 * @param item - Schema enforcing each item's scalar limits.
 * @returns The bounded list schema.
 */
function list<T extends z.ZodType>(item: T) {
  return jsonText(2 * 1024 * 1024, z.array(item).max(128));
}

const numberText = z
  .string()
  .regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/)
  .transform(Number);

export const customFieldValueSchemas = {
  ...scalarSchemas,
  integer: numberText.pipe(scalarSchemas.integer),
  decimal: numberText.pipe(scalarSchemas.decimal),
  boolean: z.enum(["true", "false"]).transform((value) => value === "true"),
  money: jsonText(64 * 1024, scalarSchemas.money),
  json: jsonText(128 * 1024, scalarSchemas.json),
  text_list: list(scalarSchemas.text),
  integer_list: list(scalarSchemas.integer),
  decimal_list: list(scalarSchemas.decimal),
  date_list: list(scalarSchemas.date),
  datetime_list: list(scalarSchemas.datetime),
  url_list: list(scalarSchemas.url),
};
