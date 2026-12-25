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
  TEXT: text.refine((value) => !/[\r\n]/.test(value)),
  TEXTAREA: text,
  INTEGER: z.int(),
  DECIMAL: z
    .number()
    .gt(-1e13)
    .lt(1e13)
    .refine((value) => Number(value.toFixed(9)) === value),
  BOOLEAN: z.boolean(),
  DATE: z.iso.date(),
  DATETIME: z.iso.datetime({ offset: true }).pipe(text),
  URL: postgresStringSchema
    .refine((value) => utf8.encode(value).length <= 2048)
    .pipe(z.url({ protocol: /^(https?|mailto|sms|tel)$/ })),
  MONEY: z.strictObject({
    amount: z.string().regex(/^-?\d+(?:\.\d+)?$/),
    currency: z.string().regex(/^[A-Z]{3}$/),
  }),
  JSON: z.custom<JsonValue>().refine((value) => value !== null, {
    error: "Use null to clear a field",
  }),
};

const integerText = z
  .string()
  .refine((value) => (getDecimalParts(value)?.exponent ?? -Infinity) >= 0)
  .transform(Number)
  .pipe(scalarSchemas.INTEGER);

const decimalText = z
  .string()
  .refine((value) => (getDecimalParts(value)?.exponent ?? -Infinity) >= -9)
  .transform(Number)
  .pipe(scalarSchemas.DECIMAL);

export const customFieldValueSchemas = {
  ...scalarSchemas,
  INTEGER: integerText,
  DECIMAL: decimalText,
  BOOLEAN: z.enum(["true", "false"]).transform((value) => value === "true"),
  MONEY: jsonText(64 * 1024, scalarSchemas.MONEY),
  JSON: jsonText(128 * 1024, scalarSchemas.JSON),
  TEXT_LIST: list(scalarSchemas.TEXT),
  INTEGER_LIST: list(integerText, "number"),
  DECIMAL_LIST: list(decimalText, "number"),
  DATE_LIST: list(scalarSchemas.DATE),
  DATETIME_LIST: list(scalarSchemas.DATETIME),
  URL_LIST: list(scalarSchemas.URL),
};
