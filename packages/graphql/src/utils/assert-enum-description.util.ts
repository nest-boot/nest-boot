/**
 * Validates documentation at declaration time, including for untyped callers.
 * @param name - Enum name or qualified member name.
 * @param description - Description supplied by the declaration.
 * @throws {Error} When the description is missing or blank.
 */
export function assertEnumDescription(
  name: string,
  description: unknown,
): void {
  if (typeof description !== "string" || !description.trim()) {
    throw new Error(`GraphQL enum ${name} requires a description.`);
  }
}
