/**
 * Handles rejected PostgreSQL parameters for an optional primary key lookup.
 * @param error - Driver error from a read by ID.
 * @returns Null for invalid text, out-of-range numbers or invalid encoding.
 * @throws {Error} Re-throws all unrelated errors.
 */
export function nullOnInvalidId(error: unknown): null {
  if (
    error instanceof Error &&
    "code" in error &&
    (error.code === "22P02" || error.code === "22003" || error.code === "22021")
  ) {
    return null;
  }
  throw error;
}
