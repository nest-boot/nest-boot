/**
 * Populates a null-prototype dictionary with authorized `[key, value]` entries.
 * @param filtered - Target null-prototype dictionary
 * @param decisions - Evaluated `[key, value, allowed]` tuples
 * @param onAuthorizedEntry - Optional hook invoked for each authorized value
 * @returns Populated `filtered` dictionary
 */
export function populateAuthorizedRecord(
  filtered: Record<string, unknown>,
  decisions: readonly (readonly [string, unknown, boolean])[],
  onAuthorizedEntry?: (value: unknown) => void,
): Record<string, unknown> {
  for (const [key, value, allowed] of decisions) {
    if (allowed) {
      onAuthorizedEntry?.(value);
      Object.defineProperty(filtered, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
  }
  return filtered;
}
