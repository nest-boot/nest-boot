/**
 * Validates class decorators for storage controllers and resolvers.
 * @param decorators - Candidate class decorator array.
 * @param label - Configuration label used in error messages.
 */
export function assertClassDecorators(
  decorators: readonly ClassDecorator[],
  label: "redirect" | "upload",
): void {
  if (!Array.isArray(decorators)) {
    throw new Error(`File ${label} decorators must be an array`);
  }
  if (decorators.some((decorator) => typeof decorator !== "function")) {
    throw new Error(
      `File ${label} decorators must be an array of class decorators`,
    );
  }
}
