/**
 * Returns whether the value uses the YYYY-MM-DD date-only format.
 * @param value - Value to inspect or transform.
 * @returns Whether the value uses the YYYY-MM-DD date-only format.
 */
export function isDateOnly(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
