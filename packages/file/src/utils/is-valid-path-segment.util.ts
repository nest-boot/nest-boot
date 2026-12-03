/**
 * Returns whether a path segment is non-empty and free of traversal or separators.
 * @param segment - Single path component to validate.
 * @returns True when the segment is safe for a storage path.
 */
export function isValidPathSegment(segment: string): boolean {
  return (
    Boolean(segment) &&
    segment !== "." &&
    segment !== ".." &&
    !segment.includes("/") &&
    !segment.includes("\\")
  );
}
