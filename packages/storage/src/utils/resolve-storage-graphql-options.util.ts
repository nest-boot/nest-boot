import type { DynamicResolverOptions } from "@nest-boot/graphql";

import type { StorageGraphQLOptions } from "../interfaces/storage-graphql-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";

/**
 * Resolves and validates {@link StorageGraphQLOptions} with defaults.
 * @param options - Optional user-supplied module options.
 * @returns Validated dynamic resolver options.
 */
export function resolveStorageGraphQLOptions(
  options: StorageGraphQLOptions = {},
): Required<DynamicResolverOptions> {
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options)
  ) {
    throw new Error("Storage GraphQL options must be an object");
  }
  const { decorators = [] } = options;

  assertClassDecorators(decorators, "GraphQL");

  return { decorators };
}
