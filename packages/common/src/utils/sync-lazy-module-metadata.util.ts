import { Scope } from "@nestjs/common";
import { MODULE_PATH } from "@nestjs/common/constants.js";
import { LazyModuleLoader, ModulesContainer } from "@nestjs/core";
import { targetModulesByContainer } from "@nestjs/core/router/router-module.js";

import type { EnhancerWrapper } from "../types/enhancer-wrapper.type.js";
import { invalidateModuleRefCaches } from "./invalidate-module-ref-caches.util.js";

interface ApplicationProviderApplyEntry {
  moduleKey: string;
  providerKey: string | symbol;
  scope?: Scope;
}

interface DependenciesScannerLike {
  applicationProvidersApplyMap?: ApplicationProviderApplyEntry[];
}

interface ContainerLike {
  bindGlobalScope?: () => void;
}

interface LazyInstanceLoaderLike {
  container?: ContainerLike;
  createInstancesOfDependencies: (modules?: ModulesContainer) => Promise<void>;
}

const patchedInstanceLoaders = new WeakSet<object>();

/**
 * Synchronizes container metadata that Nest's `DependenciesScanner.scan()` runs
 * only once before `InstanceLoader`, and hooks `LazyModuleLoader`'s dedicated
 * `InstanceLoader` so `{ global: true }` host modules (such as `forRoot` /
 * `forRootAsync` option hosts) and scoped global enhancers are bound onto lazy
 * modules before their providers and controllers are instantiated.
 * @param lazyModuleLoader - Active container lazy module loader.
 * @param modulesContainer - Active Nest modules container.
 */
export function syncLazyModuleMetadata(
  lazyModuleLoader: LazyModuleLoader,
  modulesContainer: ModulesContainer,
): void {
  const internals = lazyModuleLoader as unknown as {
    dependenciesScanner?: DependenciesScannerLike;
    instanceLoader?: LazyInstanceLoaderLike;
  };

  const applySynchronization = (): void => {
    internals.instanceLoader?.container?.bindGlobalScope?.();

    const applyEntries =
      internals.dependenciesScanner?.applicationProvidersApplyMap ?? [];
    for (const entry of applyEntries) {
      if (entry.scope !== Scope.REQUEST && entry.scope !== Scope.TRANSIENT) {
        continue;
      }
      const enhancerWrapper = modulesContainer
        .get(entry.moduleKey)
        ?.injectables.get(entry.providerKey) as EnhancerWrapper | undefined;
      if (!enhancerWrapper) {
        continue;
      }
      for (const mod of modulesContainer.values()) {
        for (const target of [
          ...mod.controllers.values(),
          ...mod.entryProviders,
        ]) {
          const attached =
            (target.getEnhancersMetadata() as EnhancerWrapper[] | undefined) ??
            [];
          if (!attached.includes(enhancerWrapper)) {
            target.addEnhancerMetadata(enhancerWrapper as never);
          }
        }
      }
    }

    const targetModules = targetModulesByContainer.get(modulesContainer);
    if (targetModules) {
      const pathMetadataKey = MODULE_PATH + modulesContainer.applicationId;
      for (const mod of modulesContainer.values()) {
        if (Reflect.hasMetadata(pathMetadataKey, mod.metatype)) {
          targetModules.add(mod);
        }
      }
    }

    invalidateModuleRefCaches(modulesContainer);
  };

  const lazyInstanceLoader = internals.instanceLoader;
  if (lazyInstanceLoader && !patchedInstanceLoaders.has(lazyInstanceLoader)) {
    patchedInstanceLoaders.add(lazyInstanceLoader);
    const original =
      lazyInstanceLoader.createInstancesOfDependencies.bind(lazyInstanceLoader);
    lazyInstanceLoader.createInstancesOfDependencies = async (
      modules?: ModulesContainer,
    ): Promise<void> => {
      applySynchronization();
      await original(modules);
    };
  }
}
