/**
 * Checks whether an S3 client error indicates a missing object (`404` / `NotFound` / `NoSuchKey`).
 * @param error - Thrown value from S3 command execution.
 * @returns True when the object was not found.
 */
export function isS3NotFoundError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as {
    name?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    candidate.name === "NotFound" ||
    candidate.name === "NoSuchKey" ||
    candidate.$metadata?.httpStatusCode === 404
  );
}
