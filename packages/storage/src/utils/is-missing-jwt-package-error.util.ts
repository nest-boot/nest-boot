const MISSING_JWT_PACKAGE_PATTERN =
  /Cannot find (?:package|module) ['"]@nest-boot\/jwt['"]/;

/**
 * Checks whether a dynamic import failure indicates that `@nest-boot/jwt` itself is not installed
 * (while surfacing broken transitive imports inside an installed `@nest-boot/jwt`).
 * @param error - Thrown module resolution error.
 * @returns True when `@nest-boot/jwt` itself could not be found.
 */
export function isMissingJwtPackageError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as { code?: string; message?: string };
  return (
    (candidate.code === "ERR_MODULE_NOT_FOUND" ||
      candidate.code === "MODULE_NOT_FOUND") &&
    typeof candidate.message === "string" &&
    MISSING_JWT_PACKAGE_PATTERN.test(candidate.message)
  );
}
