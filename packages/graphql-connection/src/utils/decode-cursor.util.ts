import { GraphQLError } from "graphql";
import { z } from "zod";

import type { Cursor } from "../types/cursor.type.js";

export const idCursor = z.strictObject({ id: z.string() });

const timestamp = z
  .string()
  .refine((value) => Number.isFinite(Date.parse(value)));

const timestampCursor = idCursor.extend({ value: timestamp });

export const customCursor = idCursor.extend({
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
});

/**
 * Reads the boundary required by the requested order.
 * @param encoded - Cursor returned by the connection.
 * @param field - Explicit primary sort field, if supplied.
 * @returns The validated cursor values.
 */
export function decodeCursor(encoded: string, field?: string): Cursor {
  try {
    const payload: unknown = JSON.parse(
      Buffer.from(encoded, "base64").toString(),
    );
    switch (field) {
      case "id":
      case undefined:
        return idCursor.parse(payload);
      case "createdAt":
        return timestampCursor.parse(payload);
      default:
        return customCursor.parse(payload);
    }
  } catch {
    throw new GraphQLError(
      "Invalid pagination cursor for this order. Start from the first page.",
      { extensions: { code: "BAD_USER_INPUT" } },
    );
  }
}
