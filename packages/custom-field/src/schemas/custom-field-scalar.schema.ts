import { z } from "zod";

import type { JsonValue } from "../types/json-value.type.js";
import { getDecimalParts } from "../utils/get-decimal-parts.util.js";
import { jsonText, utf8 } from "../utils/json-text.util.js";
import { list } from "../utils/list.util.js";
import { postgresStringSchema } from "./postgres-string.schema.js";

const text = postgresStringSchema.refine(
  (value) => utf8.encode(value).length <= 64 * 1024,
);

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
