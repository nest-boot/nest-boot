import type { DynamicResolverOptions } from "../interfaces/dynamic-resolver-options.interface.js";

/**
 * Validates the resolved `DynamicResolverOptions` returned by `useFactory`.
 * @template TResolver - The resolver whose options are validated.
 * @param rawOptions - Raw options returned by `factoryOptions.useFactory`.
 * @returns Validated decorators and optional resolver subclass factory.
 */
export function validateDynamicResolverOptions<TResolver extends object>(
  rawOptions: unknown,
): {
  enabled: boolean;
  decorators: ClassDecorator[];
  extend?: DynamicResolverOptions<TResolver>["extend"];
} {
  if (
    typeof rawOptions !== "object" ||
    rawOptions === null ||
    Array.isArray(rawOptions)
  ) {
    throw new Error("Dynamic resolver factory must return an options object");
  }
  const {
    enabled = true,
    decorators = [],
    extend,
  } = rawOptions as DynamicResolverOptions<TResolver>;
  if (typeof enabled !== "boolean") {
    throw new Error("Dynamic resolver enabled must be a boolean");
  }
  if (extend !== undefined && typeof extend !== "function") {
    throw new Error("Dynamic resolver extend must be a subclass factory");
  }
  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Dynamic resolver decorators must be an array of class decorators",
    );
  }
  return { enabled, decorators, extend };
}
