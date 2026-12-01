import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { DecoratedZodObject } from "../../types/decorated-zod-object.type.js";
import { getZodSchema } from "./get-zod-schema.util.js";

/**
 * Converts a decorated class to a typed Zod object schema.
 *
 * The inferred output uses all of the class's non-function data properties,
 * while the runtime shape contains only properties registered with
 * {@link ZodField}. An undecorated property therefore remains visible to
 * TypeScript but is not validated or preserved by the default object schema.
 * Decorate every property that must be present in parsed output, and keep its
 * declaration aligned with any schema coercions or transforms.
 * @param target - The decorated class constructor
 * @returns The assembled object schema
 */
export function toZodSchema<T extends object>(
  target: ZodClass<T>,
): DecoratedZodObject<T> {
  const schema = getZodSchema(target);

  if (!schema) {
    throw new TypeError(
      `${target.name || "Anonymous class"} has no ZodField or ZodObject metadata`,
    );
  }

  return schema;
}
