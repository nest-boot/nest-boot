import type { ConfigureResolverOptions } from "@nest-boot/graphql";

import { assertClassDecorators } from "./assert-class-decorators.util.js";

/**
 * Resolves and validates temporary-upload resolver options with defaults.
 * @param options - Optional synchronous upload resolver options, or `false` to omit the resolver.
 * @returns Validated resolver decorator configuration, or `null` when disabled.
 */
export function resolveUploadResolverOptions(
  options?: false | ConfigureResolverOptions,
): { decorators: readonly ClassDecorator[] } | null {
  if (options === false) {
    return null;
  }
  if (
    options !== undefined &&
    (typeof options !== "object" || options === null || Array.isArray(options))
  ) {
    throw new Error("File upload options must be an object");
  }
  const { decorators = [] } = options ?? {};

  assertClassDecorators(decorators, "upload");

  return { decorators };
}
