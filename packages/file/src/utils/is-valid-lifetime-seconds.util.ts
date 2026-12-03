const MAX_PRESIGNED_LIFETIME = 7 * 24 * 60 * 60;

/**
 * Validates that a signature lifetime in seconds is within the S3 7-day bound.
 * @param expiresIn - Lifetime in seconds.
 * @returns True when `expiresIn` is a safe integer between 1 and 604800.
 */
export function isValidLifetimeSeconds(expiresIn: number): boolean {
  return (
    Number.isSafeInteger(expiresIn) &&
    expiresIn >= 1 &&
    expiresIn <= MAX_PRESIGNED_LIFETIME
  );
}
