/**
 * Returns the keys of the members of an enum object.
 *
 * Besides its members, the object TypeScript emits for an enum holds a reverse
 * mapping ("value -> name") for every numeric member, and the exports of a
 * namespace merged with the enum (functions, arrays, objects). None of them
 * is a member of the enum.
 * @param enumRef Runtime enum object.
 * @returns Enum keys excluding numeric reverse mappings.
 */
export function getEnumMemberKeys(enumRef: Record<string, unknown>): string[] {
  return Object.keys(enumRef).filter(
    (key) =>
      !isReverseMappingKey(enumRef, key) && isPrimitiveValue(enumRef[key]),
  );
}
/**
 * @param enumRef Runtime enum object.
 * @param key Property name.
 * @returns Whether the key is a numeric reverse mapping.
 */
function isReverseMappingKey(
  enumRef: Record<string, unknown>,
  key: string,
): boolean {
  if (!isNaN(parseInt(key, 10))) {
    return true;
  }
  // "Infinity" and "NaN" are reverse mapping keys "parseInt" cannot read, but
  // only a reverse mapping points back to a numeric member named after its key
  const memberName = enumRef[key];
  if (typeof memberName !== "string") {
    return false;
  }
  const memberValue = enumRef[memberName];
  return typeof memberValue === "number" && String(memberValue) === key;
}

/**
 * @param value Value to process.
 * @returns Whether the value is a primitive.
 */
function isPrimitiveValue(value: unknown): boolean {
  return (
    typeof value !== "function" && (typeof value !== "object" || value === null)
  );
}
