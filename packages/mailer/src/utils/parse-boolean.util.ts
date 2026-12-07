/**
 * Returns parsed boolean, or undefined when no value is configured.
 * @param value - Value to inspect or transform.
 * @param name - Name used to identify the resource.
 * @returns Parsed boolean, or undefined when no value is configured.
 */
export function parseBoolean(
  value: string | boolean | undefined,
  name: string,
): boolean | undefined {
  if (typeof value === "boolean") {
    return value;
  }
  if (value === undefined || value === "") {
    return undefined;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }
  throw new Error(`${name} must be either true or false`);
}
