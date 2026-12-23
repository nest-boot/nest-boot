import { GraphQLError } from "graphql";
import type { FieldType } from "mikro-orm-filter-query-schema";
import { z } from "zod";

import type { CursorDecodeOptions } from "../interfaces/cursor-decode-options.interface.js";
import type { Cursor } from "../types/cursor.type.js";
import { isPostgresDateInRange } from "./is-postgres-date-in-range.util.js";

export const idCursor = z.strictObject({ id: z.string() });

const uuidCursor = idCursor.extend({ id: z.uuid() });
const bigintCursor = idCursor.extend({
  // Bound the decimal input before conversion and never round through Number.
  id: z
    .string()
    .regex(/^-?\d{1,19}$/)
    .transform(BigInt)
    .pipe(z.int64())
    .transform(String),
});

/**
 * @param column - SQL type of the entity's ID column.
 * @returns The cursor schema shared by ID ordering and tie breakers.
 */
function getCursorSchema(column?: string) {
  switch (column) {
    case "uuid":
      return uuidCursor;
    case "bigint":
    case "int8":
    case "bigserial":
    case "serial8":
      return bigintCursor;
    default:
      return idCursor;
  }
}

const anyScalarValue = z.union([z.string(), z.number(), z.boolean()]);

/**
 * Returns the Zod scalar schema matching a connection sort field type.
 * @param type - Configured or inferred sort field type.
 * @returns The Zod validator for non-null cursor values.
 */
function getValueSchema(type?: FieldType): z.ZodType {
  switch (type) {
    case "string":
      return z.string();
    case "number":
      return z.number();
    case "boolean":
      return z.boolean();
    case "date":
      return z.iso.date().refine(isPostgresDateInRange);
    case "datetime":
      return z.iso
        .datetime({ offset: true, local: true })
        .refine(isPostgresDateInRange);
    default:
      return anyScalarValue;
  }
}

/**
 * Reads and validates the boundary required by the requested order.
 * @param encoded - Cursor returned by the connection.
 * @param options - Sort field, expected scalar type, and nullability constraints.
 * @returns The validated cursor values.
 */
export function decodeCursor(
  encoded: string,
  options: CursorDecodeOptions = {},
): Cursor {
  try {
    const payload: unknown = JSON.parse(
      Buffer.from(encoded, "base64").toString(),
    );
    const schema = getCursorSchema(options.idColumnType);
    if (!options.field || options.field === "id") {
      return schema.parse(payload);
    }
    const baseValue = getValueSchema(options.type);
    const value = options.nonNullable ? baseValue : z.nullable(baseValue);
    return schema.extend({ value }).parse(payload) as Cursor;
  } catch {
    throw new GraphQLError(
      "Invalid pagination cursor for this order. Start from the first page.",
      { extensions: { code: "BAD_USER_INPUT" } },
    );
  }
}
