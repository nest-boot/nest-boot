import type { ZodFieldDefinition } from "../../types/zod-field-definition.type.js";

/**
 * Returns field schema or factory that accepts undefined.
 * @param definition - Field schema or schema factory.
 * @returns Field schema or factory that accepts undefined.
 */
export function optionalDefinition(
  definition: ZodFieldDefinition,
): ZodFieldDefinition {
  return typeof definition === "function"
    ? (zod) => definition(zod).optional()
    : definition.optional();
}
