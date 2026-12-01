import { z } from "zod";

import { parseCustomFieldJson } from "./parse-custom-field-json.util.js";

export const utf8 = new TextEncoder();

/**
 * @param maxBytes - Maximum UTF-8 bytes before decoding.
 * @param schema - Validation for the decoded value.
 * @param listItems - Selects list parsing and preserves numeric tokens when requested.
 * @returns A schema for the submitted JSON text.
 */
export function jsonText<T>(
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
