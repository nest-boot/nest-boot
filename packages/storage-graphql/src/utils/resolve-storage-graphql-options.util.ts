import type { DynamicResolverOptions } from "@nest-boot/graphql";

import type { StorageGraphQLModuleOptions } from "../interfaces/storage-graphql-module-options.interface.js";

/**
 * Resolves and validates {@link StorageGraphQLModuleOptions} with defaults.
 * @param options - Optional user-supplied module options.
 * @returns Validated dynamic resolver options.
 */
export function resolveStorageGraphQLOptions(
  options: StorageGraphQLModuleOptions = {},
): Required<DynamicResolverOptions> {
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options)
  ) {
    throw new Error("Storage GraphQL options must be an object");
  }
  const { decorators = [] } = options;

  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Storage GraphQL decorators must be an array of class decorators",
    );
  }

  return { decorators };
}
