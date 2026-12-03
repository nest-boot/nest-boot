import { type DynamicModule, Module, type Provider } from "@nestjs/common";
import { LazyModuleLoader, ModuleRef, ModulesContainer } from "@nestjs/core";

import type { ConditionalModuleOptions } from "./interfaces/conditional-module-options.interface.js";
import type { ConditionalModuleLoader } from "./types/conditional-module-loader.type.js";
import { syncLazyModuleMetadata } from "./utils/sync-lazy-module-metadata.util.js";

/**
 * Helper module that conditionally loads a deferred NestJS module during
 * provider initialization based on a DI-resolved predicate.
 */
@Module({})
export class ConditionalModule {
  /**
   * Conditionally registers the module returned by `loader` when `options.useFactory`
   * resolves to `true`.
   *
   * Because evaluation runs during provider instantiation rather than module scanning,
   * `options.useFactory` can inject asynchronous singleton providers such as
   * `ConfigService` while still registering controllers, middleware, resolvers,
   * global enhancers, and lifecycle hooks before `NestApplication.init()` runs.
   * @template TArgs - Tuple of provider values injected into `options.useFactory`.
   * @param loader - Deferred factory returning the module or dynamic module to load.
   * @param options - Optional imports, static DI tokens, and predicate factory.
   * @returns Synchronous dynamic module hosting the conditional loader.
   */
  static registerWhen<TArgs extends unknown[] = []>(
    loader: ConditionalModuleLoader,
    options: ConditionalModuleOptions<TArgs>,
  ): DynamicModule {
    class ConditionalHostModule {}
    Module({})(ConditionalHostModule);

    const loaderToken = Symbol("CONDITIONAL_MODULE_LOADER");
    const guardToken = Symbol("CONDITIONAL_MODULE_GUARD");

    const loaderProvider: Provider = {
      provide: loaderToken,
      inject: [LazyModuleLoader, ModulesContainer, ...(options.inject ?? [])],
      useFactory: async (
        lazyModuleLoader: LazyModuleLoader,
        modulesContainer: ModulesContainer,
        ...args: TArgs
      ): Promise<boolean> => {
        const shouldLoad = await options.useFactory(...args);
        if (!shouldLoad) {
          return false;
        }

        syncLazyModuleMetadata(lazyModuleLoader, modulesContainer);
        await lazyModuleLoader.load(loader);
        return true;
      },
    };

    const guardProvider: Provider = {
      provide: guardToken,
      inject: [ModulesContainer, ModuleRef],
      useFactory: (
        modulesContainer: ModulesContainer,
        moduleRef: ModuleRef,
      ): true => {
        const hostModule = [...modulesContainer.values()].find(
          (candidate) =>
            candidate.providers.get(ModuleRef)?.instance === moduleRef,
        );
        const loaderWrapper = hostModule?.providers.get(loaderToken);
        if (loaderWrapper && !loaderWrapper.isDependencyTreeStatic()) {
          throw new Error(
            "ConditionalModule.registerWhen() only supports static providers in `inject`; request-scoped dependencies cannot be evaluated during module initialization.",
          );
        }
        return true;
      },
    };

    return {
      module: ConditionalHostModule,
      ...(options.imports ? { imports: options.imports } : {}),
      providers: [loaderProvider, guardProvider],
    };
  }
}
