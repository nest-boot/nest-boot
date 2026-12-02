import type { DynamicResolverOptions } from "@nest-boot/graphql";

import type { FileGraphQLOptions } from "../interfaces/file-graphql-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";

/**
 * Resolves and validates {@link FileGraphQLOptions} with defaults.
 * @param options - Optional user-supplied module options.
 * @returns Validated dynamic resolver options.
 */
export function resolveFileGraphQLOptions(
  options: FileGraphQLOptions = {},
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
