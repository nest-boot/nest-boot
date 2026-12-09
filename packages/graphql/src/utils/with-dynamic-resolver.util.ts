import type { DynamicModule, Provider, Type } from "@nestjs/common";

import type { DynamicResolverFactoryOptions } from "../interfaces/dynamic-resolver-factory-options.interface.js";
import { createDynamicResolverProviders } from "./create-dynamic-resolver-providers.util.js";

/**
 * Returns a new {@link DynamicModule} with an isolated dynamic resolver and its
 * configuration provider attached, preserving `baseResolver` as the DI token when
 * wrapping an existing shorthand registration or appending a new one.
 * @param dynamicModule - Base dynamic module (such as `super.forRoot(...)` or `super.forRootAsync(...)`).
 * @param baseResolver - Base resolver class defining the GraphQL handlers.
 * @param factoryOptions - DI factory resolving {@link DynamicResolverOptions}.
 * @returns Enhanced dynamic module.
 */
export function withDynamicResolver<
  TResolver extends object,
  TArgs extends unknown[] = [],
>(
  dynamicModule: DynamicModule,
  baseResolver: Type<TResolver>,
  factoryOptions: DynamicResolverFactoryOptions<TArgs, TResolver>,
): DynamicModule {
  const [entryProvider, configProvider] = createDynamicResolverProviders(
    baseResolver,
    factoryOptions,
  );

  const existingProviders = dynamicModule.providers ?? [];
  const hasBaseResolver = existingProviders.includes(baseResolver);
  const mappedProviders: Provider[] = existingProviders.map((entry) =>
    entry === baseResolver ? entryProvider : entry,
  );

  if (!hasBaseResolver) {
    mappedProviders.push(entryProvider);
  }
  mappedProviders.push(configProvider);

  return {
    ...dynamicModule,
    providers: mappedProviders,
  };
}
