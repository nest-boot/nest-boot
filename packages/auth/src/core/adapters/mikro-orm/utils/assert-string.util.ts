/**
 * Rejects non-string values before applying a string comparison.
 * @param value - Value to inspect or transform.
 */
export function assertString(value: unknown): asserts value is string {
  if (typeof value !== "string") {
    throw new TypeError("Value must be a string");
  }
}
