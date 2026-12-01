/**
 * Checks whether a value is Promise-like (`Thenable`).
 * @param value - Candidate return value
 * @returns `true` when `value` exposes a callable `.then`
 */
export function isPromiseLike<T = unknown>(
  value: unknown,
): value is PromiseLike<T> {
  return (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}
