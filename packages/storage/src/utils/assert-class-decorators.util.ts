/**
 * Validates class decorators passed to a dynamic storage controller.
 * @param decorators - Candidate class decorator array.
 * @param label - Controller label used in error messages.
 */
export function assertClassDecorators(
  decorators: ClassDecorator[],
  label: "download" | "upload",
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
