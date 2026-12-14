/**
 * Returns parsed boolean, or undefined when no value is configured.
 * @param value - Value to inspect or transform.
 * @returns Parsed boolean, or undefined when no value is configured.
 */
export function parseBoolean(value?: string): boolean | undefined {
  const normalized = value?.trim().toLowerCase();
  return normalized ? normalized === "true" : undefined;
}
