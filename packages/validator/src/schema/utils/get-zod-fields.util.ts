import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodFieldDefinition } from "../../types/zod-field-definition.type.js";
import { fieldsByPrototype } from "../constants/metadata.constants.js";

/**
 * Returns field definitions collected from the class and its ancestors.
 * @param target - Object that receives the configuration.
 * @returns Field definitions collected from the class and its ancestors.
 */
export function getZodFields(
  target: ZodClass,
): Map<string, ZodFieldDefinition> {
  const prototypes: object[] = [];
  let prototype: object | null = target.prototype;

  while (prototype && prototype !== Object.prototype) {
    prototypes.unshift(prototype);
    prototype = Object.getPrototypeOf(prototype) as object | null;
  }

  const fields = new Map<string, ZodFieldDefinition>();

  for (const current of prototypes) {
    for (const [propertyName, definition] of fieldsByPrototype.get(current) ??
      []) {
      fields.set(propertyName, definition);
    }
  }

  return fields;
}
