import type { FactoryProvider, ModuleMetadata } from "@nestjs/common";

/**
 * Factory configuration used by `ConditionalModule.registerWhen` to evaluate
 * via Nest DI whether a deferred module should be loaded.
 * @template TArgs - Tuple of provider values injected into {@link useFactory}.
 */
export interface ConditionalModuleOptions<TArgs extends unknown[] = []> {
  /** Optional modules imported into the conditional host scope to satisfy {@link inject}. */
  imports?: ModuleMetadata["imports"];

  /** Optional static DI tokens injected into {@link useFactory}. */
  inject?: FactoryProvider["inject"];

  /** Evaluates whether the target module should be loaded. */
  useFactory: (...args: TArgs) => boolean | Promise<boolean>;
}
