import { GraphQLError } from "graphql";
import type { FieldType } from "mikro-orm-filter-query-schema";
import { z } from "zod";

import type { CursorDecodeOptions } from "../interfaces/cursor-decode-options.interface.js";
import type { Cursor } from "../types/cursor.type.js";

export const idCursor = z.strictObject({ id: z.string() });

const dateValue = z.union([
  z.iso.datetime({ offset: true, local: true }),
  z.iso.date(),
]);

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
      return dateValue;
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
    if (!options.field || options.field === "id") {
      return idCursor.parse(payload);
    }
    const baseValue = getValueSchema(options.type);
    const value = options.nonNullable ? baseValue : z.nullable(baseValue);
    return idCursor.extend({ value }).parse(payload) as Cursor;
  } catch {
    throw new GraphQLError(
      "Invalid pagination cursor for this order. Start from the first page.",
      { extensions: { code: "BAD_USER_INPUT" } },
    );
  }
}
