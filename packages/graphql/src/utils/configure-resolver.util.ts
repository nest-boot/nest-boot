import type { Type } from "@nestjs/common";
import { Resolver } from "@nestjs/graphql";

import type { ConfigureResolverOptions } from "../interfaces/configure-resolver-options.interface.js";

/**
 * Creates an isolated GraphQL resolver subclass with optional class `decorators`
 * applied synchronously before Nest scans module metadata.
 * @template TResolver - Base resolver class type.
 * @param baseResolver - Base resolver class defining the GraphQL handlers.
 * @param options - Optional class decorators.
 * @returns An isolated subclass of `baseResolver`, or `baseResolver` unchanged when no decorators are given.
 * @throws {Error} When `decorators` is invalid or a decorator returns a replacement constructor.
 */
export function configureResolver<TResolver extends object>(
  baseResolver: Type<TResolver>,
  options: ConfigureResolverOptions = {},
): Type<TResolver> {
  const { decorators = [] } = options;

  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error("Resolver decorators must be an array of class decorators");
  }

  if (decorators.length === 0) {
    return baseResolver;
  }

  const Base = baseResolver as new (...args: unknown[]) => object;
  const ConfiguredResolver = class extends Base {} as Type<TResolver>;
  Object.defineProperty(ConfiguredResolver, "name", {
    value: baseResolver.name,
  });

  // Register ConfiguredResolver in @nestjs/graphql TypeMetadataStorage as a concrete
  // resolver subclass while preserving Base's @Resolver(() => Type) metadata.
  Resolver()(ConfiguredResolver);

  for (const decorator of decorators) {
    const result = decorator(ConfiguredResolver);
    if (result !== undefined && result !== ConfiguredResolver) {
      throw new Error("Resolver decorators cannot replace the resolver class");
    }
  }

  return ConfiguredResolver;
}
