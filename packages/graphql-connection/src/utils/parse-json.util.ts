/**
 * Returns parsed JSON value, or the original non-string input.
 * @param value - Value to inspect or transform.
 * @returns Parsed JSON value, or the original non-string input.
 */
export function parseJson(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      throw new Error("Filter must be a valid JSON string");
    }
  }
  return value;
}
