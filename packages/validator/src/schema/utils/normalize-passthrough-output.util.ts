/**
 * Returns validated output with prototype-sensitive properties handled safely.
 * @param value - Value to inspect or transform.
 * @returns Validated output with prototype-sensitive properties handled safely.
 */
export function normalizePassthroughOutput(
  value: Record<string, unknown>,
): Record<string, unknown> {
  const output: Record<string, unknown> = {};

  // Data descriptors avoid invoking inherited setters for special key names.
  for (const [key, propertyValue] of Object.entries(value)) {
    Object.defineProperty(output, key, {
      configurable: true,
      enumerable: true,
      value: propertyValue,
      writable: true,
    });
  }

  return output;
}
