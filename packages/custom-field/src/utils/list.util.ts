import { z } from "zod";

import { jsonText } from "./json-text.util.js";

/**
 * Applies the item count and encoded size limits to the whole list.
 * @param item - Schema enforcing each item's scalar limits.
 * @param listItems - Keep numeric tokens exact until item validation.
 * @returns The bounded list schema.
 */
export function list<T extends z.ZodType>(
  item: T,
  listItems: "scalar" | "number" = "scalar",
) {
  return jsonText(2 * 1024 * 1024, z.array(item), listItems);
}
