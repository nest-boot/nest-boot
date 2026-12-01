/**
 * Checks whether a value is a non-null, non-array plain object record.
 * @param value - Candidate value to inspect
 * @returns `true` when `value` is a non-null, non-array object
 */
export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
