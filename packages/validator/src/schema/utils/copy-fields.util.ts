import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodFieldDefinition } from "../../types/zod-field-definition.type.js";
import { getZodFields } from "./get-zod-fields.util.js";
import { registerZodField } from "./register-zod-field.util.js";

/**
 * Copies selected field definitions into a mapped DTO class.
 * @param source - Source value to read from.
 * @param target - Object that receives the configuration.
 * @param include - Predicate selecting fields to copy.
 * @param transform - Transformation applied to each copied field definition.
 */
export function copyFields(
  source: ZodClass,
  target: ZodClass,
  include: (propertyName: string) => boolean = () => true,
  transform: (definition: ZodFieldDefinition) => ZodFieldDefinition = (
    definition,
  ) => definition,
): void {
  for (const [propertyName, definition] of getZodFields(source)) {
    if (include(propertyName)) {
      registerZodField(target.prototype, propertyName, transform(definition));
    }
  }
}
