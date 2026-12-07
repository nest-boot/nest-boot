/**
 * Returns parsed boolean, or undefined when no value is configured.
 * @param value - Value to inspect or transform.
 * @returns Parsed boolean, or undefined when no value is configured.
 */
export function parseBoolean(value?: string | boolean): boolean | undefined {
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = value?.trim().toLowerCase();
  return normalized ? normalized === "true" : undefined;
}
