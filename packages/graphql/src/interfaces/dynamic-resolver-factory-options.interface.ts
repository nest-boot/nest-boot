import type { FactoryProvider } from "@nestjs/common";

import type { DynamicResolverOptions } from "./dynamic-resolver-options.interface.js";

/** Factory configuration used to resolve {@link DynamicResolverOptions} via Nest DI. */
export interface DynamicResolverFactoryOptions<
  TArgs extends unknown[] = [],
  TResolver extends object = object,
> {
  /** Optional DI tokens injected into {@link useFactory}. */
  inject?: FactoryProvider["inject"];

  /** Resolves resolver registration state and decorators synchronously or asynchronously. */
  useFactory: (
    ...args: TArgs
  ) =>
    | DynamicResolverOptions<TResolver>
    | Promise<DynamicResolverOptions<TResolver>>;
}
