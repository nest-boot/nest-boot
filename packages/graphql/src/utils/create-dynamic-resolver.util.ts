import type { Type } from "@nestjs/common";
import { Resolver } from "@nestjs/graphql";

/**
 * Creates an isolated GraphQL resolver subclass with optional class `decorators`
 * applied synchronously before Nest scans module metadata.
 * @template TResolver - Base resolver class type.
 * @param baseResolver - Base resolver class defining the GraphQL handlers.
 * @param decorators - Class decorators in application order.
 * @returns An isolated subclass of `baseResolver`, or `baseResolver` unchanged when no decorators are given.
 * @throws {TypeError} When a decorator returns a replacement constructor.
 */
export function createDynamicResolver<TResolver extends object>(
  baseResolver: Type<TResolver>,
  decorators: readonly ClassDecorator[] = [],
): Type<TResolver> {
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
      throw new TypeError(
        "Resolver decorators cannot replace the resolver class",
      );
    }
  }

  return ConfiguredResolver;
}
