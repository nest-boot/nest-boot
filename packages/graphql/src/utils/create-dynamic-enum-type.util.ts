import type { DynamicEnumType } from "../interfaces/dynamic-enum-type.interface.js";

/**
 * Declares a stable type reference for an enum whose members belong to one application.
 * @param options - Public GraphQL type metadata.
 * @returns An immutable reference shared by fields and their module registration.
 */
export function createDynamicEnumType(
  options: DynamicEnumType,
): DynamicEnumType {
  return Object.freeze({ ...options });
}
