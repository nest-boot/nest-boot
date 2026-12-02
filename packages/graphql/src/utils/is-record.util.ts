/**
 * Returns whether the value is a non-null object.
 * @param value - Value to inspect or transform.
 * @returns Whether the value is a non-null object.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
