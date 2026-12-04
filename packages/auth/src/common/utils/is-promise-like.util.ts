/**
 * Checks whether a value is a thenable (`PromiseLike`).
 * @param value - Candidate value returned by a method or predicate.
 * @returns `true` when the value exposes a callable `then` property.
 */
export function isPromiseLike<T = unknown>(
  value: unknown,
): value is PromiseLike<T> {
  return (
    value !== null &&
    (typeof value === "object" || typeof value === "function") &&
    typeof (value as { then?: unknown }).then === "function"
  );
}
