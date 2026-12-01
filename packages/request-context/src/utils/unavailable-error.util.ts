/**
 * Returns error explaining that the helper requires an HTTP request context.
 * @param helper - HTTP helper whose context is required.
 * @returns Error explaining that the helper requires an HTTP request context.
 */
export function unavailableError(helper: "cookies" | "headers"): Error {
  return new Error(
    `${helper}() is only available within an HTTP request context`,
  );
}
