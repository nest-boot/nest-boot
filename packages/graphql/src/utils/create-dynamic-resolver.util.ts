import {
  type FactoryProvider,
  Scope,
  type ScopeOptions,
  type Type,
} from "@nestjs/common";
import {
  ENTRY_PROVIDER_WATERMARK,
  EXCEPTION_FILTERS_METADATA,
  GUARDS_METADATA,
  INTERCEPTORS_METADATA,
  OPTIONAL_DEPS_METADATA,
  PARAMTYPES_METADATA,
  PIPES_METADATA,
  SCOPE_OPTIONS_METADATA,
  SELF_DECLARED_DEPS_METADATA,
} from "@nestjs/common/constants.js";
import { LazyModuleLoader, ModuleRef, ModulesContainer } from "@nestjs/core";
import { DiscoverableMetaHostCollection } from "@nestjs/core/discovery/discoverable-meta-host-collection.js";
import { registerClassRef } from "@nestjs/core/helpers/class-ref-registry.js";
import { STATIC_CONTEXT } from "@nestjs/core/injector/constants.js";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";

import {
  dynamicCallbacksByClass,
  injectableOverridesByModules,
  overriddenProviderTokensByModules,
  placeholderResolvers,
  runtimeResolvers,
  savedDynamicMetadataByClass,
} from "../constants/create-dynamic-resolver.constants.js";
import type { DynamicResolver } from "../interfaces/dynamic-resolver.interface.js";
import type { DynamicResolverFactoryOptions } from "../interfaces/dynamic-resolver-factory-options.interface.js";
import type { EnhancerCacheEntry } from "../interfaces/enhancer-cache-entry.interface.js";
import type { LazyMetadataStorageInternal } from "../interfaces/lazy-metadata-storage-internal.interface.js";
import type { EnhancerWrapper } from "../types/enhancer-wrapper.type.js";
import { cleanupRuntimeResolverMetadata } from "./cleanup-runtime-resolver-metadata.util.js";
import { ensureContainerReplaceHook } from "./ensure-container-replace-hook.util.js";
import { ensureSchemaFactoryHook } from "./ensure-schema-factory-hook.util.js";
import { getConstructorOwner } from "./get-constructor-owner.util.js";
import { getNoTargetMetadataBucket } from "./get-no-target-metadata-bucket.util.js";
import { invalidateModuleRefCaches } from "./invalidate-module-ref-caches.util.js";
import { resolveGraphInspector } from "./resolve-graph-inspector.util.js";
import { validateDynamicResolverOptions } from "./validate-dynamic-resolver-options.util.js";

const ENHANCER_METADATA_ENTRIES = [
  [GUARDS_METADATA, "guard"],
  [INTERCEPTORS_METADATA, "interceptor"],
  [PIPES_METADATA, "pipe"],
  [EXCEPTION_FILTERS_METADATA, "filter"],
] as const;

let nextDynamicResolverId = 0;

/**
 * Creates an isolated GraphQL resolver subclass and paired factory provider that mounts
 * a per-container runtime subclass with dynamic class decorators (including Nest enhancers)
 * during module initialization while preserving base resolver, caller-attached, and
 * request-scoped enhancer metadata. Both `resolver` and `provider` must be registered
 * on the same `@Module()`.
 * @param baseResolver - Base resolver class defining the GraphQL handlers.
 * @param factoryOptions - DI factory resolving {@link DynamicResolverOptions}.
 * @returns Paired `{ resolver, provider }` for registration on the same module.
 */
export function createDynamicResolver<
  TResolver extends object,
  TArgs extends unknown[] = [],
>(
  baseResolver: Type<TResolver>,
  factoryOptions: DynamicResolverFactoryOptions<TArgs, TResolver>,
): DynamicResolver<TResolver> {
  ensureSchemaFactoryHook();
  ensureContainerReplaceHook();
  const Base = baseResolver as new (...args: unknown[]) => object;
  const registrationId = ++nextDynamicResolverId;
  const configToken = Symbol(
    `DYNAMIC_RESOLVER:${baseResolver.name}:${String(registrationId)}`,
  );

  const ctorOwner = getConstructorOwner(Base);
  const baseParamtypes = [
    ...((Reflect.getMetadata(PARAMTYPES_METADATA, Base) as
      | unknown[]
      | undefined) ?? []),
  ];
  const baseSelfParams = [
    ...((Reflect.getMetadata(SELF_DECLARED_DEPS_METADATA, Base) as
      | { index: number; param: unknown }[]
      | undefined) ?? []),
  ];
  const baseOptionalIds = [
    ...((Reflect.getOwnMetadata(OPTIONAL_DEPS_METADATA, ctorOwner) as
      | number[]
      | undefined) ?? []),
  ];
  const configParamIndex = Math.max(
    baseParamtypes.length,
    ...baseSelfParams.map((item) => item.index + 1),
  );

  const resolver = class extends Base {
    constructor(...ctorArgs: unknown[]) {
      if (new.target === resolver) {
        throw new Error(
          `Dynamic resolver "${baseResolver.name}" was not initialized; ensure its provider is registered on the same module and only injects static providers`,
        );
      }
      super(...ctorArgs.slice(0, configParamIndex));
    }
  } as Type<TResolver>;
  Object.defineProperty(resolver, "name", { value: baseResolver.name });
  Reflect.defineMetadata(ENTRY_PROVIDER_WATERMARK, true, resolver);

  // Append `configToken` after `Base`'s constructor dependencies so Nest's `Injector`
  // awaits `provider` (applying decorators and binding enhancers) before instantiating
  // `runtimeResolver`, while preserving `Base`'s constructor & `@Optional()` DI metadata.
  const nextParamtypes = Array.from({ length: configParamIndex + 1 }, (_, i) =>
    i === configParamIndex ? Object : baseParamtypes[i],
  );
  Reflect.defineMetadata(PARAMTYPES_METADATA, nextParamtypes, resolver);
  Reflect.defineMetadata(
    SELF_DECLARED_DEPS_METADATA,
    [...baseSelfParams, { index: configParamIndex, param: configToken }],
    resolver,
  );
  Reflect.defineMetadata(OPTIONAL_DEPS_METADATA, baseOptionalIds, resolver);
  placeholderResolvers.add(resolver);

  const provider: FactoryProvider<Type<TResolver>> = {
    provide: configToken,
    inject: [
      ModulesContainer,
      ModuleRef,
      LazyModuleLoader,
      ...(factoryOptions.inject ?? []),
    ],
    useFactory: async (
      modulesContainer: ModulesContainer,
      moduleRef: ModuleRef,
      lazyModuleLoader: LazyModuleLoader,
      ...args: TArgs
    ): Promise<Type<TResolver>> => {
      const hostModule = [...modulesContainer.values()].find(
        (candidate) =>
          candidate.providers.get(ModuleRef)?.instance === moduleRef,
      );
      const originalWrapper = hostModule
        ? [...hostModule.providers.values()].find(
            (wrapper) => wrapper.metatype === resolver,
          )
        : undefined;
      if (!hostModule || !originalWrapper) {
        const overriddenTokens =
          overriddenProviderTokensByModules.get(modulesContainer);
        if (
          hostModule &&
          overriddenTokens &&
          [...overriddenTokens].some((token) => hostModule.providers.has(token))
        ) {
          validateDynamicResolverOptions(
            await factoryOptions.useFactory(...args),
          );
          return resolver;
        }
        throw new Error(
          `Dynamic resolver "${baseResolver.name}" and its provider must be registered on the same module`,
        );
      }

      const graphInspector = resolveGraphInspector(lazyModuleLoader);
      const rawEnhancerCache: unknown = graphInspector?.enhancersMetadataCache;
      const enhancerCache = Array.isArray(rawEnhancerCache)
        ? (rawEnhancerCache as EnhancerCacheEntry[])
        : undefined;

      const { enabled, decorators, extend } =
        validateDynamicResolverOptions<TResolver>(
          await factoryOptions.useFactory(...args),
        );

      if (!enabled) {
        // Keep the DI token resolvable as null. GraphQL scans the static
        // instance even for request-scoped entries, so clear its prototype too.
        DiscoverableMetaHostCollection.removeInstanceWrappers(
          modulesContainer,
          [originalWrapper],
        );
        originalWrapper.metatype = () => null;
        originalWrapper.inject = [];
        originalWrapper.getInstanceByContextId(STATIC_CONTEXT).instance = null;
        invalidateModuleRefCaches(modulesContainer);
        return resolver;
      }

      // Leave `resolver` unmutated as a compile-time registration placeholder so shared
      // dynamic modules never leak decorators across containers.
      const HandlerBase = extend?.(resolver) ?? resolver;
      if (
        HandlerBase !== resolver &&
        !(HandlerBase.prototype instanceof resolver)
      ) {
        throw new Error(
          "Dynamic resolver extend must return the supplied base or a subclass",
        );
      }
      const runtimeResolver =
        class extends (HandlerBase as Type<object>) {} as Type<TResolver>;
      Object.defineProperty(runtimeResolver, "name", {
        value: baseResolver.name,
      });
      Reflect.defineMetadata(ENTRY_PROVIDER_WATERMARK, true, runtimeResolver);

      const noTargetBucket = getNoTargetMetadataBucket();
      const noTargetStart = noTargetBucket.length;

      try {
        for (const decorator of decorators) {
          const result = decorator(runtimeResolver);
          if (result !== undefined && result !== runtimeResolver) {
            throw new Error(
              "Dynamic resolver decorators cannot replace the resolver class",
            );
          }
        }

        const capturedCallbacks: (() => void)[] = [];
        const lazyStorage =
          LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
        const targetCallbacks =
          lazyStorage.lazyMetadataByTarget.get(runtimeResolver);
        if (targetCallbacks) {
          lazyStorage.lazyMetadataByTarget.delete(runtimeResolver);
          capturedCallbacks.push(...targetCallbacks);
        }
        if (noTargetBucket.length > noTargetStart) {
          capturedCallbacks.push(...noTargetBucket.splice(noTargetStart));
        }
        if (capturedCallbacks.length > 0) {
          dynamicCallbacksByClass.set(runtimeResolver, capturedCallbacks);
        }

        const expectedScope = originalWrapper.scope ?? Scope.DEFAULT;
        const expectedDurable = originalWrapper.durable ?? false;
        if (Reflect.hasOwnMetadata(SCOPE_OPTIONS_METADATA, runtimeResolver)) {
          const ownScope = Reflect.getOwnMetadata(
            SCOPE_OPTIONS_METADATA,
            runtimeResolver,
          ) as ScopeOptions | undefined;
          if (
            ownScope === undefined ||
            (ownScope.scope === undefined && ownScope.durable === undefined)
          ) {
            Reflect.deleteMetadata(SCOPE_OPTIONS_METADATA, runtimeResolver);
          } else {
            const effectiveScope = ownScope.scope ?? expectedScope;
            const effectiveDurable = ownScope.durable ?? expectedDurable;
            if (
              effectiveScope !== expectedScope ||
              effectiveDurable !== expectedDurable
            ) {
              throw new Error(
                "Dynamic resolver decorators cannot change resolver scope or durability; declare scope on the base @Resolver() or @Injectable() instead",
              );
            }
            Reflect.defineMetadata(
              SCOPE_OPTIONS_METADATA,
              { scope: effectiveScope, durable: effectiveDurable },
              runtimeResolver,
            );
          }
        }

        runtimeResolvers.add(runtimeResolver);

        DiscoverableMetaHostCollection.removeInstanceWrappers(
          modulesContainer,
          [originalWrapper],
        );

        originalWrapper.metatype = runtimeResolver;
        if (originalWrapper.instance) {
          Object.setPrototypeOf(
            originalWrapper.instance,
            runtimeResolver.prototype as object,
          );
        }
        registerClassRef(runtimeResolver);
        hostModule.assignControllerUniqueId(runtimeResolver);

        // NestJS >=12.6 `DiscoverableMetaHostCollection.getMetaKeysByInstanceWrapper`
        // walks the prototype chain (`runtimeResolver -> resolver -> Base`), indexing
        // base, caller-attached, and runtime tags together.
        DiscoverableMetaHostCollection.inspectProvider(
          modulesContainer,
          originalWrapper,
        );

        const attachedEnhancers = new Set<EnhancerWrapper>(
          (originalWrapper.getEnhancersMetadata() as
            | EnhancerWrapper[]
            | undefined) ?? [],
        );
        for (const [metadataKey, subtype] of ENHANCER_METADATA_ENTRIES) {
          const enhancers = Reflect.getMetadata(
            metadataKey,
            runtimeResolver,
          ) as unknown[] | undefined;
          for (const enhancer of enhancers ?? []) {
            if (typeof enhancer === "function") {
              const enhancerType = enhancer as Type;
              const existingWrapper = hostModule.injectables.get(enhancerType);
              if (!existingWrapper || !attachedEnhancers.has(existingWrapper)) {
                if (!existingWrapper) {
                  hostModule.addInjectable(enhancerType, subtype);
                  const pendingOverride = injectableOverridesByModules
                    .get(modulesContainer)
                    ?.get(enhancerType);
                  if (pendingOverride) {
                    hostModule.replace(enhancerType, pendingOverride);
                  }
                }
                const wrapper = hostModule.injectables.get(enhancerType);
                if (wrapper) {
                  originalWrapper.addEnhancerMetadata(wrapper);
                  attachedEnhancers.add(wrapper);
                  if (!existingWrapper) {
                    const prototype = wrapper.createPrototype(
                      STATIC_CONTEXT,
                    ) as object | undefined;
                    if (prototype) {
                      wrapper.setInstanceByContextId(STATIC_CONTEXT, {
                        instance: prototype,
                      });
                    }
                  }
                  if (enhancerCache) {
                    graphInspector?.insertEnhancerMetadataCache?.({
                      moduleToken: hostModule.token,
                      classRef: originalWrapper.token,
                      enhancerInstanceWrapper: wrapper,
                      targetNodeId: wrapper.id,
                      subtype,
                    });
                  }
                }
              }
            }
          }
        }

        if (
          originalWrapper.scope === Scope.REQUEST ||
          originalWrapper.isTransient
        ) {
          graphInspector?.inspectInstanceWrapper?.(originalWrapper, hostModule);
        }

        invalidateModuleRefCaches(modulesContainer);
      } catch (error) {
        if (noTargetBucket.length > noTargetStart) {
          noTargetBucket.splice(noTargetStart);
        }
        dynamicCallbacksByClass.delete(runtimeResolver);
        savedDynamicMetadataByClass.delete(runtimeResolver);
        cleanupRuntimeResolverMetadata(runtimeResolver);
        throw error;
      } finally {
        DiscoverableMetaHostCollection.metaHostLinks.delete(runtimeResolver);
      }

      return runtimeResolver;
    },
  };

  return {
    resolver,
    provider,
  };
}
