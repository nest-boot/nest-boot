import type { ZodClass } from "../../interfaces/zod-class.interface.js";

/**
 * Returns named DTO class used by mapped-type helpers.
 * @param name - Name used to identify the resource.
 * @returns Named DTO class used by mapped-type helpers.
 */
export function createMappedClass<T extends object>(name: string): ZodClass<T> {
  class MappedClass {}

  Object.defineProperty(MappedClass, "name", { value: name });
  return MappedClass as ZodClass<T>;
}
