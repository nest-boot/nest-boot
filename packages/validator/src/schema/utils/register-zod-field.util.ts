import type { ZodFieldDefinition } from "../../types/zod-field-definition.type.js";
import {
  fieldsByPrototype,
  metadataRevision,
} from "../constants/metadata.constants.js";

/**
 * Stores a field schema and advances the metadata version.
 * @param target - Object that receives the configuration.
 * @param propertyName - Name of the decorated DTO property.
 * @param definition - Field schema or schema factory.
 */
export function registerZodField(
  target: object,
  propertyName: string,
  definition: ZodFieldDefinition,
): void {
  let fields = fieldsByPrototype.get(target);

  if (!fields) {
    fields = new Map();
    fieldsByPrototype.set(target, fields);
  }

  fields.set(propertyName, definition);
  metadataRevision.version += 1;
}
