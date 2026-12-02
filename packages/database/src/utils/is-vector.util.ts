/**
 * Checks that a value is a non-empty vector of finite numbers.
 * @param value - The value to check
 * @returns Whether the value is a valid numeric vector
 */
export function isVector(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length === 0) {
    return false;
  }

  for (const item of value) {
    if (!Number.isFinite(item)) {
      return false;
    }
  }

  return true;
}
