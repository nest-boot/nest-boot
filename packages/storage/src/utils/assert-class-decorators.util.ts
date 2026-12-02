/**
 * Validates class decorators for storage controllers and resolvers.
 * @param decorators - Candidate class decorator array.
 * @param label - Configuration label used in error messages.
 */
export function assertClassDecorators(
  decorators: ClassDecorator[],
  label: "download" | "upload" | "GraphQL",
): void {
  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      `Storage ${label} decorators must be an array of class decorators`,
    );
  }
}
