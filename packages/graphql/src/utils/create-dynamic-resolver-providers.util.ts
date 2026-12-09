import type { ClassProvider, FactoryProvider, Type } from "@nestjs/common";

import type { DynamicResolverFactoryOptions } from "../interfaces/dynamic-resolver-factory-options.interface.js";
import { createDynamicResolver } from "./create-dynamic-resolver.util.js";

/**
 * Registers a dynamic resolver under its original class token.
 * @template TResolver - The resolver instance.
 * @template TArgs - Dependencies for the registration factory.
 * @param base - Class declaring the handlers and their constructor dependencies.
 * @param options - Application-specific registration.
 * @returns The entry provider and its configuration provider for the same module.
 */
export function createDynamicResolverProviders<
  TResolver extends object,
  TArgs extends unknown[] = [],
>(
  base: Type<TResolver>,
  options: DynamicResolverFactoryOptions<TArgs, TResolver>,
): [ClassProvider<TResolver>, FactoryProvider<Type<TResolver>>] {
  const { resolver, provider } = createDynamicResolver(base, options);
  return [{ provide: base, useClass: resolver }, provider];
}
