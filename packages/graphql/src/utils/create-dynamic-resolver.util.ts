import {
  type FactoryProvider,
  type InjectionToken,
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
import {
  LazyModuleLoader,
  ModuleRef,
  ModulesContainer,
  NestContainer,
} from "@nestjs/core";
import { DiscoverableMetaHostCollection } from "@nestjs/core/discovery/discoverable-meta-host-collection.js";
import { registerClassRef } from "@nestjs/core/helpers/class-ref-registry.js";
import { STATIC_CONTEXT } from "@nestjs/core/injector/constants.js";
import { RESOLVER_TYPE_METADATA } from "@nestjs/graphql/dist/graphql.constants.js";
import { GraphQLSchemaFactory } from "@nestjs/graphql/dist/schema-builder/graphql-schema.factory.js";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/type-metadata.storage.js";

import type { DynamicResolver } from "../interfaces/dynamic-resolver.interface.js";
import type { DynamicResolverFactoryOptions } from "../interfaces/dynamic-resolver-factory-options.interface.js";

type ContainerModule =
  ModulesContainer extends Map<string, infer TModule> ? TModule : never;
type ProviderWrapper =
  ContainerModule["providers"] extends Map<unknown, infer TWrapper>
    ? TWrapper
    : never;
type EnhancerWrapper = ReturnType<
  ProviderWrapper["getEnhancersMetadata"]
>[number];

interface EnhancerCacheEntry {
  moduleToken: string;
  classRef: unknown;
  enhancerInstanceWrapper?: EnhancerWrapper;
  targetNodeId?: string;
  enhancerRef?: unknown;
  methodKey?: string;
  subtype: "guard" | "interceptor" | "pipe" | "filter";
}

interface GraphInspectorLike {
  enhancersMetadataCache?: EnhancerCacheEntry[];
  insertEnhancerMetadataCache?: (entry: EnhancerCacheEntry) => void;
  inspectInstanceWrapper?: (
    wrapper: ProviderWrapper,
    moduleRef: ContainerModule,
  ) => void;
}

interface ResolverClassMetadata {
  target: unknown;
  typeFn?: () => unknown;
  isAbstract?: boolean;
}

interface ClassDirectiveMetadataLike {
  target: unknown;
  sdl: string;
}

interface ClassExtensionsMetadataLike {
  target: unknown;
  value: Record<string, unknown>;
}

interface TargetMetadataCollectionLike {
  resolver?: ResolverClassMetadata;
  _resolver?: ResolverClassMetadata;
}

interface TypeMetadataStorageInternal {
  queries: { target: unknown }[];
  mutations: { target: unknown }[];
  subscriptions: { target: unknown }[];
  fieldResolvers: { target: unknown }[];
  compiledResolvers?: {
    queries: { target: unknown }[];
    mutations: { target: unknown }[];
    subscriptions: { target: unknown }[];
  };
  addResolverMetadata: (metadata: ResolverClassMetadata) => void;
  addDirectiveMetadata: (metadata: ClassDirectiveMetadataLike) => void;
  addExtensionsMetadata: (metadata: ClassExtensionsMetadataLike) => void;
  metadataByTargetCollection: {
    storageMap: Map<unknown, TargetMetadataCollectionLike>;
    storageList: TargetMetadataCollectionLike[];
    all: {
      argumentType: { target: unknown }[];
      inputType: { target: unknown }[];
      objectType: { target: unknown }[];
      resolver: { target: unknown }[];
      classDirectives: ClassDirectiveMetadataLike[];
      classExtensions: ClassExtensionsMetadataLike[];
      fieldDirectives: { target: unknown }[];
      fieldExtensions: { target: unknown }[];
      interface: Map<unknown, { target: unknown }>;
    };
  };
}

interface SavedDynamicGraphQLMetadata {
  resolver?: ResolverClassMetadata;
  classDirectives: ClassDirectiveMetadataLike[];
  classExtensions: ClassExtensionsMetadataLike[];
}

interface LazyMetadataStorageInternal {
  lazyMetadataByTarget: Map<unknown, (() => void)[]>;
  load: (
    types?: unknown[],
    options?: { skipFieldLazyMetadata?: boolean },
  ) => void;
}

const ENHANCER_METADATA_ENTRIES = [
  [GUARDS_METADATA, "guard"],
  [INTERCEPTORS_METADATA, "interceptor"],
  [PIPES_METADATA, "pipe"],
  [EXCEPTION_FILTERS_METADATA, "filter"],
] as const;

type InjectableReplaceOptions = Parameters<NestContainer["replace"]>[1] &
  Record<string, unknown>;

let nextDynamicResolverId = 0;
let schemaFactoryHookInstalled = false;
let containerReplaceHookInstalled = false;
const injectableOverridesByModules = new WeakMap<
  ModulesContainer,
  Map<unknown, InjectableReplaceOptions>
>();
const overriddenProviderTokensByModules = new WeakMap<
  ModulesContainer,
  Set<InjectionToken>
>();
const placeholderResolvers = new WeakSet<Type>();
const runtimeResolvers = new WeakSet<Type>();
const dynamicCallbacksByClass = new WeakMap<Type, (() => void)[]>();
const savedDynamicMetadataByClass = new WeakMap<
  Type,
  SavedDynamicGraphQLMetadata
>();

/**
 * Finds the shared `NO_TARGET_METADATA` callback array in `@nestjs/graphql` `LazyMetadataStorage`.
 * @returns Mutable callback array when allocated by `@nestjs/graphql`, otherwise `undefined`.
 */
function getNoTargetMetadataBucket(): (() => void)[] | undefined {
  const lazyStorage =
    LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
  for (const [key, bucket] of lazyStorage.lazyMetadataByTarget.entries()) {
    if (typeof key === "symbol" && key.description === "NO_TARGET_METADATA") {
      return bucket;
    }
  }
  return undefined;
}

/**
 * Installs an idempotent hook on `GraphQLSchemaFactory.prototype.create` so dynamic
 * resolver classes materialize their `@nestjs/graphql` `TypeMetadataStorage` entries only
 * during schema generation and release them immediately afterward.
 */
function ensureSchemaFactoryHook(): void {
  if (schemaFactoryHookInstalled) {
    return;
  }
  const proto = (
    GraphQLSchemaFactory as unknown as {
      prototype?: {
        create?: (
          resolvers: readonly unknown[],
          ...rest: unknown[]
        ) => Promise<unknown>;
      };
    }
  ).prototype;
  if (!proto || typeof proto.create !== "function") {
    return;
  }
  const originalCreate = proto.create;
  let pendingSchemaBuild: Promise<void> = Promise.resolve();
  schemaFactoryHookInstalled = true;
  proto.create = async function (
    this: unknown,
    resolvers: readonly unknown[],
    ...rest: unknown[]
  ): Promise<unknown> {
    const previousBuild = pendingSchemaBuild;
    let releaseBuild!: () => void;
    pendingSchemaBuild = new Promise<void>((resolve) => {
      releaseBuild = resolve;
    });
    await previousBuild;

    const activeRuntimeTargets: Type[] = [];
    const placeholderCleanups: (() => void)[] = [];
    try {
      for (const candidate of Array.isArray(resolvers) ? resolvers : []) {
        if (typeof candidate === "function") {
          if (runtimeResolvers.has(candidate as Type)) {
            activeRuntimeTargets.push(candidate as Type);
            ensureResolverTypeMetadata(candidate as Type);
          } else if (placeholderResolvers.has(candidate as Type)) {
            placeholderCleanups.push(
              ensurePlaceholderResolverTypeMetadata(candidate as Type),
            );
          }
        }
      }
      return await originalCreate.call(this, resolvers, ...rest);
    } finally {
      for (const cleanupPlaceholder of placeholderCleanups) {
        cleanupPlaceholder();
      }
      for (const target of activeRuntimeTargets) {
        cleanupRuntimeResolverMetadata(target);
      }
      releaseBuild();
    }
  };
}

/**
 * Records `@nestjs/testing` overrides (`overrideProvider`, `overrideGuard`,
 * `overrideInterceptor`, `overridePipe`, `overrideFilter`) per container in `WeakMap`s
 * so dynamically attached enhancers and overridden resolver providers work seamlessly.
 */
function ensureContainerReplaceHook(): void {
  if (containerReplaceHookInstalled) {
    return;
  }
  const proto = (
    NestContainer as unknown as {
      prototype?: {
        replace?: (
          toReplace: unknown,
          options: InjectableReplaceOptions,
        ) => void;
      };
    }
  ).prototype;
  if (!proto || typeof proto.replace !== "function") {
    return;
  }
  const originalReplace = proto.replace;
  containerReplaceHookInstalled = true;
  proto.replace = function (
    this: NestContainer,
    toReplace: unknown,
    options: InjectableReplaceOptions,
  ): void {
    const modules = this.getModules();
    if (options.isProvider) {
      let overriddenTokens = overriddenProviderTokensByModules.get(modules);
      if (!overriddenTokens) {
        overriddenTokens = new Set();
        overriddenProviderTokensByModules.set(modules, overriddenTokens);
      }
      overriddenTokens.add(toReplace as InjectionToken);
    } else {
      let overrides = injectableOverridesByModules.get(modules);
      if (!overrides) {
        overrides = new Map();
        injectableOverridesByModules.set(modules, overrides);
      }
      overrides.set(toReplace, options);
    }
    originalReplace.call(this, toReplace, options);
  };
}

/**
 * Resolves the active `GraphInspector` from Nest's `LazyModuleLoader` when
 * graph inspection (`snapshot: true`) is enabled.
 * @param lazyModuleLoader - Container lazy module loader.
 * @returns Graph inspector instance, if present.
 */
function resolveGraphInspector(
  lazyModuleLoader: LazyModuleLoader,
): GraphInspectorLike | undefined {
  return (
    lazyModuleLoader as unknown as {
      instanceLoader?: { graphInspector?: GraphInspectorLike };
    }
  ).instanceLoader?.graphInspector;
}

/**
 * Clears any prematurely initialized `InstanceLinksHost` caches across module `ModuleRef`
 * providers so post-bootstrap `ModuleRef.get()` sees updated resolver instances.
 * @param modulesContainer - Active Nest modules container.
 */
function invalidateModuleRefCaches(modulesContainer: ModulesContainer): void {
  for (const candidate of modulesContainer.values()) {
    const ref = candidate.providers.get(ModuleRef)?.instance as
      | { _instanceLinksHost?: unknown }
      | undefined;
    if (ref) {
      delete ref._instanceLinksHost;
    }
  }
}

/**
 * Returns the nearest constructor-declaring class in `type`'s prototype chain,
 * matching NestJS `Injector.getConstructorOwner` for `@Optional()` parameter flags.
 * @param type - Resolver constructor to inspect.
 * @returns Class owning the effective constructor metadata.
 */
function getConstructorOwner(type: new (...args: unknown[]) => object): object {
  let current: unknown = type;
  while (typeof current === "function" && current !== Function.prototype) {
    if (
      Reflect.hasOwnMetadata(PARAMTYPES_METADATA, current) ||
      Reflect.hasOwnMetadata(OPTIONAL_DEPS_METADATA, current) ||
      Reflect.hasOwnMetadata(SELF_DECLARED_DEPS_METADATA, current)
    ) {
      return current;
    }
    current = Object.getPrototypeOf(current);
  }
  return type;
}

/**
 * Loads `@nestjs/graphql` lazy class metadata along `target`'s prototype chain and resolves
 * inherited `{ typeFn, isAbstract }` defaults when `target` declares no own `@Resolver()`.
 * @param target - Placeholder or runtime resolver class.
 * @param typeStorage - Internal `TypeMetadataStorage` view.
 * @param lazyStorage - Internal `LazyMetadataStorage` view.
 * @returns Inherited `{ typeFn, isAbstract }` defaults.
 */
function resolveInheritedResolverDefaults(
  target: Type,
  typeStorage: TypeMetadataStorageInternal,
  lazyStorage: LazyMetadataStorageInternal,
): { typeFn: (() => unknown) | undefined; isAbstract: boolean } {
  const lineage: unknown[] = [];
  for (
    let current: unknown = target;
    typeof current === "function" && current !== Function.prototype;
    current = Object.getPrototypeOf(current)
  ) {
    lineage.push(current);
  }
  lazyStorage.load(lineage, { skipFieldLazyMetadata: true });

  if (Reflect.hasOwnMetadata(RESOLVER_TYPE_METADATA, target)) {
    return { typeFn: undefined, isAbstract: false };
  }

  let inheritedIsAbstract: boolean | undefined;
  let inheritedTypeFn: (() => unknown) | undefined;
  let typeFnResolved = false;

  for (
    let current: unknown = Object.getPrototypeOf(target);
    typeof current === "function" && current !== Function.prototype;
    current = Object.getPrototypeOf(current)
  ) {
    const meta =
      typeStorage.metadataByTargetCollection.storageMap.get(current)?.resolver;
    const hasOwnType = Reflect.hasOwnMetadata(RESOLVER_TYPE_METADATA, current);
    if (
      inheritedIsAbstract === undefined &&
      (meta !== undefined || hasOwnType)
    ) {
      inheritedIsAbstract = Boolean(meta?.isAbstract);
    }
    if (!typeFnResolved && (meta?.typeFn !== undefined || hasOwnType)) {
      inheritedTypeFn = meta?.typeFn;
      typeFnResolved = true;
    }
    if (inheritedIsAbstract !== undefined && typeFnResolved) {
      break;
    }
  }

  return {
    typeFn: inheritedTypeFn,
    isAbstract: inheritedIsAbstract ?? false,
  };
}

/**
 * Materializes minimal `@Resolver` metadata for a shared `resolver` placeholder during
 * `preview: true` schema builds and returns a cleanup callback for `finally`.
 * @param placeholder - Shared dynamic resolver placeholder class.
 * @returns Cleanup callback for `finally`.
 */
function ensurePlaceholderResolverTypeMetadata(placeholder: Type): () => void {
  const lazyStorage =
    LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
  const typeStorage =
    TypeMetadataStorage as unknown as TypeMetadataStorageInternal;
  const { all, storageList, storageMap } =
    typeStorage.metadataByTargetCollection;
  const inherited = resolveInheritedResolverDefaults(
    placeholder,
    typeStorage,
    lazyStorage,
  );

  const hadCollection = storageMap.has(placeholder);
  if (storageMap.get(placeholder)?.resolver) {
    return () => undefined;
  }
  typeStorage.addResolverMetadata({
    target: placeholder,
    typeFn: inherited.typeFn,
    isAbstract: inherited.isAbstract,
  });

  return () => {
    for (let i = all.resolver.length - 1; i >= 0; i -= 1) {
      if (all.resolver[i]?.target === placeholder) {
        all.resolver.splice(i, 1);
      }
    }
    if (typeStorage.compiledResolvers) {
      for (const list of [
        typeStorage.compiledResolvers.queries,
        typeStorage.compiledResolvers.mutations,
        typeStorage.compiledResolvers.subscriptions,
      ]) {
        for (let i = list.length - 1; i >= 0; i -= 1) {
          if (list[i]?.target === placeholder) {
            list.splice(i, 1);
          }
        }
      }
    }
    const col = storageMap.get(placeholder);
    if (col) {
      delete col._resolver;
      if (!hadCollection) {
        storageMap.delete(placeholder);
        const idx = storageList.indexOf(col);
        if (idx !== -1) {
          storageList.splice(idx, 1);
        }
      }
    }
  };
}

/**
 * Materializes `target`'s resolver and class decorator metadata in `TypeMetadataStorage`.
 * @param target - Runtime resolver class.
 */
function ensureResolverTypeMetadata(target: Type): void {
  const lazyStorage =
    LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
  const typeStorage =
    TypeMetadataStorage as unknown as TypeMetadataStorageInternal;
  const inherited = resolveInheritedResolverDefaults(
    target,
    typeStorage,
    lazyStorage,
  );

  const saved = savedDynamicMetadataByClass.get(target);
  if (saved) {
    for (const directive of [...saved.classDirectives].reverse()) {
      typeStorage.addDirectiveMetadata(directive);
    }
    for (const ext of [...saved.classExtensions].reverse()) {
      typeStorage.addExtensionsMetadata(ext);
    }
    if (saved.resolver) {
      typeStorage.addResolverMetadata(saved.resolver);
    }
    return;
  }

  const pendingCallbacks = dynamicCallbacksByClass.get(target);
  if (pendingCallbacks) {
    dynamicCallbacksByClass.delete(target);
    for (const callback of pendingCallbacks) {
      callback();
    }
  }

  let resolverMeta =
    typeStorage.metadataByTargetCollection.storageMap.get(target)?.resolver;
  if (!resolverMeta) {
    resolverMeta = {
      target,
      typeFn: inherited.typeFn,
      isAbstract: inherited.isAbstract,
    };
    typeStorage.addResolverMetadata(resolverMeta);
  }

  const { all } = typeStorage.metadataByTargetCollection;
  savedDynamicMetadataByClass.set(target, {
    resolver: resolverMeta,
    classDirectives: all.classDirectives.filter(
      (item) => item.target === target,
    ),
    classExtensions: all.classExtensions.filter(
      (item) => item.target === target,
    ),
  });
}

/**
 * Removes all entries targeting `runtimeResolver` from `@nestjs/graphql` `LazyMetadataStorage`
 * and `TypeMetadataStorage` after schema generation or failed decoration.
 * @param runtimeResolver - Container-local runtime resolver class to clean up.
 */
function cleanupRuntimeResolverMetadata(runtimeResolver: Type): void {
  const lazyStorage =
    LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
  const typeStorage =
    TypeMetadataStorage as unknown as TypeMetadataStorageInternal;
  lazyStorage.lazyMetadataByTarget.delete(runtimeResolver);

  const removeMatching = (items: { target: unknown }[]): void => {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (items[i]?.target === runtimeResolver) {
        items.splice(i, 1);
      }
    }
  };

  removeMatching(typeStorage.queries);
  removeMatching(typeStorage.mutations);
  removeMatching(typeStorage.subscriptions);
  removeMatching(typeStorage.fieldResolvers);
  if (typeStorage.compiledResolvers) {
    removeMatching(typeStorage.compiledResolvers.queries);
    removeMatching(typeStorage.compiledResolvers.mutations);
    removeMatching(typeStorage.compiledResolvers.subscriptions);
  }

  const { all, storageList, storageMap } =
    typeStorage.metadataByTargetCollection;
  const targetCollection = storageMap.get(runtimeResolver);
  if (targetCollection) {
    storageMap.delete(runtimeResolver);
    const listIdx = storageList.indexOf(targetCollection);
    if (listIdx !== -1) {
      storageList.splice(listIdx, 1);
    }
  }
  removeMatching(all.resolver);
  removeMatching(all.objectType);
  removeMatching(all.inputType);
  removeMatching(all.argumentType);
  removeMatching(all.classDirectives);
  removeMatching(all.classExtensions);
  removeMatching(all.fieldDirectives);
  removeMatching(all.fieldExtensions);
  all.interface.delete(runtimeResolver);
}

/**
 * Validates the resolved `DynamicResolverOptions` returned by `useFactory`.
 * @param rawOptions - Raw options returned by `factoryOptions.useFactory`.
 * @returns Normalized `{ decorators }` array.
 */
function validateDynamicResolverOptions(rawOptions: unknown): {
  decorators: ClassDecorator[];
} {
  if (
    typeof rawOptions !== "object" ||
    rawOptions === null ||
    Array.isArray(rawOptions)
  ) {
    throw new Error("Dynamic resolver factory must return an options object");
  }
  const { decorators = [] } = rawOptions as { decorators?: unknown };
  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Dynamic resolver decorators must be an array of class decorators",
    );
  }
  return { decorators: decorators as ClassDecorator[] };
}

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
  factoryOptions: DynamicResolverFactoryOptions<TArgs>,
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

      const { decorators } = validateDynamicResolverOptions(
        await factoryOptions.useFactory(...args),
      );

      // Leave `resolver` unmutated as a compile-time registration placeholder so shared
      // dynamic modules never leak decorators across containers.
      const runtimeResolver =
        class extends (resolver as Type<object>) {} as Type<TResolver>;
      Object.defineProperty(runtimeResolver, "name", {
        value: baseResolver.name,
      });
      Reflect.defineMetadata(ENTRY_PROVIDER_WATERMARK, true, runtimeResolver);

      const preExistingNoTarget = getNoTargetMetadataBucket();
      const noTargetStart = preExistingNoTarget?.length ?? 0;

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
        const postDecorateNoTarget = getNoTargetMetadataBucket();
        if (
          postDecorateNoTarget &&
          postDecorateNoTarget.length > noTargetStart
        ) {
          capturedCallbacks.push(...postDecorateNoTarget.splice(noTargetStart));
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
        } else {
          originalWrapper.instance = Object.create(
            runtimeResolver.prototype as object,
          ) as TResolver;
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
        const postCatchNoTarget = getNoTargetMetadataBucket();
        if (postCatchNoTarget && postCatchNoTarget.length > noTargetStart) {
          postCatchNoTarget.splice(noTargetStart);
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
