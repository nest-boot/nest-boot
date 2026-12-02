/**
 * Validates the resolved `DynamicResolverOptions` returned by `useFactory`.
 * @param rawOptions - Raw options returned by `factoryOptions.useFactory`.
 * @returns Normalized `{ decorators }` array.
 */
export function validateDynamicResolverOptions(rawOptions: unknown): {
  decorators: ClassDecorator[];
} {
  if (
    typeof rawOptions !== "object" ||
    rawOptions === null ||
    Array.isArray(rawOptions)
  ) {
    throw new Error("Dynamic resolver factory must return an options object");
  }
  const { decorators = [] } = rawOptions as { decorators?: unknown };
  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Dynamic resolver decorators must be an array of class decorators",
    );
  }
  return { decorators: decorators as ClassDecorator[] };
}
