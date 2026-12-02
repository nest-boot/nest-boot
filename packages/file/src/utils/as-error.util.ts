/**
 * Coerces an arbitrary thrown value into an `Error` instance.
 * @param error - Thrown value to normalize.
 * @returns Original `Error` or a new `Error(String(error))`.
 */
export function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
