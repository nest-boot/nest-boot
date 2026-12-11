const literalPath = /^\/(?:[A-Za-z0-9_~.-]+\/)*[A-Za-z0-9_~.-]+$/;

/**
 * Checks that the published JWKS URL matches a static route.
 * @param path - Configured JWKS endpoint.
 * @throws {Error} When the path is not a literal absolute path.
 */
export function assertJwksPath(path: string): void {
  if (
    typeof path !== "string" ||
    !literalPath.test(path) ||
    /(?:^|\/)\.{1,2}(?:\/|$)/.test(path)
  ) {
    throw new Error("JWKS path must be a literal absolute path");
  }
}
