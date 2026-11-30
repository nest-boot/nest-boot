import type { FactoryProvider, Type } from "@nestjs/common";

/**
 * Paired isolated resolver subclass and its configuration provider.
 * Both `resolver` and `provider` must be registered on the same `@Module()`.
 */
export interface DynamicResolver<TResolver = unknown> {
  /**
   * Placeholder subclass registered in `@Module({ providers: [resolver, provider] })`
   * (or `{ provide: BaseResolver, useClass: resolver }` to expose `BaseResolver` as the DI token).
   * Left unmutated at runtime so shared dynamic modules stay isolated across containers.
   */
  resolver: Type<TResolver>;

  /**
   * Factory provider registered on the same `@Module()` that resolves the container-local
   * decorated resolver subclass before GraphQL schema and handler discovery.
   */
  provider: FactoryProvider<Type<TResolver>>;
}
