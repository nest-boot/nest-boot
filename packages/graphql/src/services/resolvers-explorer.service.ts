import type { Abstract } from "@nestjs/common";
import { Injectable, Type } from "@nestjs/common";
import { MetadataScanner, ModulesContainer, REQUEST } from "@nestjs/core";
import type { ExternalExceptionFilterContext } from "@nestjs/core/exceptions/external-exception-filter-context.js";
import type { ExternalExceptionsHandler } from "@nestjs/core/exceptions/external-exceptions-handler.js";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host.js";
import type { ExternalContextOptions } from "@nestjs/core/helpers/external-context-creator.js";
import { ExternalContextCreator } from "@nestjs/core/helpers/external-context-creator.js";
import { ParamMetadata } from "@nestjs/core/helpers/interfaces/params-metadata.interface.js";
import {
  CONTROLLER_ID_KEY,
  STATIC_CONTEXT,
} from "@nestjs/core/injector/constants.js";
import { Injector } from "@nestjs/core/injector/injector.js";
import {
  ContextId,
  InstanceWrapper,
} from "@nestjs/core/injector/instance-wrapper.js";
import { InternalCoreModule } from "@nestjs/core/injector/internal-core-module/index.js";
import { Module } from "@nestjs/core/injector/module.js";
import { Entrypoint } from "@nestjs/core/inspector/interfaces/entrypoint.interface.js";
import { SerializedGraph } from "@nestjs/core/inspector/serialized-graph.js";
import { GraphQLError, GraphQLResolveInfo } from "graphql";
import { isObservable } from "rxjs";

import { GqlParamtype } from "../enums/gql-paramtype.enum.js";
import { GqlParamsFactory } from "../factories/params.factory.js";
import {
  PARAM_ARGS_METADATA,
  SUBSCRIPTION_OPTIONS_METADATA,
  SUBSCRIPTION_TYPE,
} from "../graphql.constants.js";
import type { ExtractedResolverMetadata } from "../interfaces/extracted-resolver-metadata.interface.js";
import type { GqlEntrypointMetadata } from "../interfaces/gql-entrypoint-metadata.interface.js";
import type { ResolverMetadata } from "../interfaces/resolver-metadata.interface.js";
import { ResolverDecoratorHost } from "../resolver-decorator-host.js";
import type { GqlContextType } from "../types/gql-context-type.type.js";
import type { SubscriptionOptions } from "../types/subscription-options.type.js";
import { createArgsMapper } from "../utils/create-args-mapper.util.js";
import { createAsyncIterator } from "../utils/create-async-iterator.util.js";
import { extractMetadata } from "../utils/extract-metadata.util.js";
import { normalizeResolverArgs } from "../utils/normalize-resolver-args.util.js";
import { BaseExplorerService } from "./base-explorer.service.js";
import { ResolverValidationService } from "./resolver-validation.service.js";

type OnSubscribe = (
  context: object,
  info: GraphQLResolveInfo,
  instance: object,
) => void;

@Injectable()
export class ResolversExplorerService extends BaseExplorerService {
  private readonly gqlParamsFactory = new GqlParamsFactory();
  private readonly injector = new Injector();
  private coreModuleRef: Module | null | undefined;

  constructor(
    private readonly modulesContainer: ModulesContainer,
    private readonly metadataScanner: MetadataScanner,
    private readonly externalContextCreator: ExternalContextCreator,
    private readonly resolverValidationService: ResolverValidationService,
    private readonly serializedGraph: SerializedGraph,
    private readonly resolverDecoratorHost: ResolverDecoratorHost,
  ) {
    super();
  }

  explore() {
    const resolvers = this.flatMap(
      this.modulesContainer.values(),
      (instance, moduleRef) => this.filterResolvers(instance, moduleRef),
    );
    return this.groupMetadata(resolvers);
  }

  filterResolvers(
    wrapper: InstanceWrapper,
    moduleRef: Module,
  ): ResolverMetadata[] {
    const { instance } = wrapper;
    if (!instance) {
      this.resolverValidationService.assertHandlersCanBeBound(
        wrapper,
        moduleRef,
      );
      return [];
    }
    const prototype = Object.getPrototypeOf(instance);

    const resolvers = this.metadataScanner
      .getAllMethodNames(prototype)
      .map((name) => extractMetadata(instance, prototype, name))
      .filter((resolver) => !!resolver);

    // An alias ("useExisting") exposes the instance of the provider it points
    // to, which is checked on its own
    if (resolvers.length > 0 && !wrapper.isAlias) {
      this.resolverValidationService.assertEnhancersCanRun(
        instance,
        prototype,
        wrapper,
        moduleRef,
        resolvers,
      );
    }

    const isRequestScoped =
      !wrapper.isDependencyTreeStatic() || wrapper.isTransient;
    return resolvers.map((resolver) => {
      this.assignResolverConstructorUniqueId(instance.constructor, moduleRef);

      const entrypointDefinition: Entrypoint<GqlEntrypointMetadata> = {
        id: `${wrapper.id}_${resolver.methodName}`,
        type: "graphql-entrypoint",
        methodName: resolver.methodName,
        className: wrapper.name,
        classNodeId: wrapper.id,
        metadata: {
          key: resolver.name,
          parentType: resolver.type,
        },
      };

      this.serializedGraph.insertEntrypoint(entrypointDefinition, wrapper.id);

      const createContext = (onSubscribe?: OnSubscribe) =>
        this.createContextCallback(
          instance,
          prototype,
          wrapper,
          moduleRef,
          resolver,
          isRequestScoped,
          onSubscribe,
        );
      if (resolver.type === SUBSCRIPTION_TYPE && !resolver.isPropertyResolver) {
        const subscriptionOptions = Reflect.getMetadata(
          SUBSCRIPTION_OPTIONS_METADATA,
          prototype[resolver.methodName],
        );
        return this.createSubscriptionMetadata(
          createContext,
          subscriptionOptions,
          resolver,
          instance,
        );
      }
      return {
        ...resolver,
        callback: createContext(),
      };
    });
  }

  createContextCallback(
    instance: Record<string, any>,
    prototype: any,
    wrapper: InstanceWrapper,
    moduleRef: Module,
    resolver: ExtractedResolverMetadata,
    isRequestScoped: boolean,
    onSubscribe?: OnSubscribe,
  ) {
    const paramsFactory = this.gqlParamsFactory;
    const isPropertyResolver = resolver.isPropertyResolver;
    const mapArgs = createArgsMapper(instance.constructor, resolver.methodName);
    const contextOptions =
      this.resolverValidationService.getContextOptions(resolver);

    if (isRequestScoped) {
      const filtersEnabled = !contextOptions || contextOptions.filters;
      let creationErrorHandler: ExternalExceptionsHandler | null | undefined;

      const resolverCallback = async (...args: any[]) => {
        let contextInstance: typeof instance | undefined;
        let contextId: ContextId | undefined;
        try {
          const gqlContext = paramsFactory.exchangeKeyForValue(
            GqlParamtype.CONTEXT,
            undefined,
            args,
          );
          contextId = this.getContextId(gqlContext);
          this.registerContextProvider(gqlContext, contextId);
          contextInstance = await this.injector.loadPerContext(
            instance,
            moduleRef,
            moduleRef.providers,
            contextId,
          );
          // The decorated method, not the instance property: the resolver
          // may have rebound it (e.g., in its constructor), which loses its
          // metadata (guards, pipes, ...)
          const callback = this.externalContextCreator.create(
            contextInstance,
            prototype[resolver.methodName],
            resolver.methodName,
            PARAM_ARGS_METADATA,
            paramsFactory,
            contextId,
            wrapper.id,
            contextOptions,
            "graphql",
          );
          const result = await callback(...args);
          onSubscribe?.(gqlContext, args[3], contextInstance);
          return result;
        } catch (err) {
          // Errors thrown by the handler pipeline were already routed
          // through the exception filters by the callback created above.
          if (contextInstance || !filtersEnabled) {
            throw err;
          }
          // Otherwise, the resolver (or one of its request-scoped
          // dependencies) could not be instantiated: route the error through
          // the filters bound to the resolver, like the HTTP router does.
          const handler = prototype[resolver.methodName];
          let exceptionsHandler: ExternalExceptionsHandler | null;
          if (contextId && this.hasNonStaticFilters(wrapper)) {
            // Those filters only exist for the request: build the handler
            // for its context
            await this.loadFiltersPerContext(wrapper, contextId);
            exceptionsHandler = this.createCreationErrorHandler(
              instance,
              handler,
              moduleRef,
              wrapper,
              contextId,
            );
          } else {
            if (creationErrorHandler === undefined) {
              creationErrorHandler = this.createCreationErrorHandler(
                instance,
                handler,
                moduleRef,
                wrapper,
              );
            }
            exceptionsHandler = creationErrorHandler;
          }
          if (!exceptionsHandler) {
            throw err;
          }
          const host = new ExecutionContextHost(
            args,
            instance.constructor as Type,
            handler,
          );
          host.setType("graphql");
          return await exceptionsHandler.next(err as Error, host);
        }
      };
      const wrappedCallback = this.withMappedArgs(resolverCallback, mapArgs);
      return isPropertyResolver
        ? wrappedCallback
        : this.resolverDecoratorHost.decorate(wrappedCallback);
    }

    if (
      this.canUseFastFieldResolver(
        instance,
        resolver.methodName,
        contextOptions,
      )
    ) {
      const resolverFn = prototype[resolver.methodName];
      return (...args: unknown[]) => {
        const result = resolverFn.apply(instance, args);
        // Match Nest's handling of Observables without wrapping plain values.
        return isObservable(result)
          ? this.externalContextCreator.transformToResult(result)
          : result;
      };
    }

    const resolverCallback = this.externalContextCreator.create<
      Record<number, ParamMetadata>,
      GqlContextType
    >(
      instance,
      prototype[resolver.methodName],
      resolver.methodName,
      PARAM_ARGS_METADATA,
      paramsFactory,
      undefined,
      undefined,
      contextOptions,
      "graphql",
    );
    const wrappedCallback = this.withMappedArgs(resolverCallback, mapArgs);
    if (onSubscribe) {
      return this.resolverDecoratorHost.decorate(async (...args: any[]) => {
        const result = await wrappedCallback(...args);
        onSubscribe(args[2], args[3], instance);
        return result;
      });
    }
    return isPropertyResolver
      ? wrappedCallback
      : this.resolverDecoratorHost.decorate(wrappedCallback);
  }

  /**
   * Rewrites the incoming arguments object onto the property names declared by
   * the `@ArgsType()`/`@InputType()` classes of the method before the resolver
   * context (and therefore any pipe, global ones included) runs.
   * @param resolverFn Resolver callback to wrap.
   * @param mapArgs Converts schema argument names to property names.
   * @returns Resolver accepting public schema argument names.
   */
  private withMappedArgs<T extends (...args: any[]) => any>(
    resolverFn: T,
    mapArgs: ((args: any) => any) | null,
  ): T {
    if (!mapArgs) {
      return resolverFn;
    }
    return ((...args: any[]) => {
      // "resolveType" callbacks receive no arguments
      // object, which is exactly what normalizeResolverArgs() detects.
      if (args.length < 2 || normalizeResolverArgs(args) !== args) {
        return resolverFn(...args);
      }
      const mappedArgs = mapArgs(args[1]);
      if (mappedArgs === args[1]) {
        return resolverFn(...args);
      }
      const nextArgs = [...args];
      nextArgs[1] = mappedArgs;
      return resolverFn(...nextArgs);
    }) as T;
  }

  createSubscriptionMetadata(
    createSubscribeContext: (onSubscribe?: OnSubscribe) => Abstract<object>,
    subscriptionOptions: SubscriptionOptions,
    resolverMetadata: ResolverMetadata,
    instanceRef: Record<string, any>,
  ) {
    const { filter, resolve } = subscriptionOptions ?? {};
    // "filter" and "resolve" receive the arguments keyed the way the handler
    // receives them (see "createContextCallback()"). The schema-named keys
    // are kept as well, so that callbacks written against them keep working.
    const mapArgs = createArgsMapper(
      instanceRef.constructor,
      resolverMetadata.methodName,
      { keepSchemaNames: true },
    );
    // Each subscription shares its context across events. Keep the actual Nest
    // instance for that operation, and reject resolve calls without a matching subscribe.
    const subscriptions = new WeakMap<
      object,
      { key: string | number; instance: object }
    >();
    const subscribe = createSubscribeContext(
      filter || resolve
        ? (context, info, instance) => {
            subscriptions.set(context, { key: info.path.key, instance });
          }
        : undefined,
    );
    const resolveFunc =
      resolve &&
      ((
        payload: unknown,
        args: unknown,
        context: unknown,
        info: GraphQLResolveInfo,
      ) => {
        const subscription = subscriptions.get(context as object);
        if (subscription?.key !== info.path.key) {
          throw new GraphQLError(
            `"${resolverMetadata.name}" can only be resolved for the events of an active subscription.`,
            { extensions: { code: "BAD_REQUEST" } },
          );
        }
        return resolve.call(
          subscription.instance,
          payload,
          mapArgs ? mapArgs(args) : args,
          context,
          info,
        );
      });
    return {
      ...resolverMetadata,
      callback: {
        resolve: resolveFunc,
        subscribe: (...args: any[]) =>
          createAsyncIterator(
            subscribe(...args),
            filter &&
              ((payload: unknown) =>
                filter.call(
                  subscriptions.get(args[2])?.instance,
                  payload,
                  mapArgs ? mapArgs(args[1]) : args[1],
                  args[2],
                )),
            args[2],
          ),
      },
    };
  }

  getAllCtors(): Abstract<object>[] {
    return this.flatMap(this.modulesContainer.values(), (wrapper) =>
      this.mapToCtor(wrapper),
    );
  }

  private mapToCtor(wrapper: InstanceWrapper): Abstract<object> | undefined {
    const { instance } = wrapper;
    if (!instance) {
      return undefined;
    }
    return instance.constructor;
  }

  /**
   * Builds the exceptions handler for errors thrown while a request-scoped
   * resolver (or one of its dependencies) is being instantiated, which happens
   * before the filter-wrapped callback exists. Mirrors the HTTP router
   * (`RouterExplorer#createRequestScopedHandler` in `@nestjs/core`).
   *
   * The handler is built for the static context, unless the filters of the
   * resolver are not all static: these are then only instantiated for a
   * request, so the handler is built for the context of the request.
   *
   * `ExternalContextCreator` does not expose its exception filter context, so
   * it is reached through a private field. Returns `null` (the error is then
   * rethrown as is) if that field is missing or has an unexpected shape.
   * @param instance Instance supplying the implementation.
   * @param handler Resolver method declaration.
   * @param moduleRef Module that owns the provider.
   * @param wrapper Nest provider wrapper.
   * @param contextId Nest dependency injection context.
   * @returns Exception handler for failures during provider creation.
   */
  private createCreationErrorHandler(
    instance: object,
    handler: (...args: any[]) => any,
    moduleRef: Module,
    wrapper: InstanceWrapper,
    contextId: ContextId = STATIC_CONTEXT,
  ): ExternalExceptionsHandler | null {
    const filtersContext: ExternalExceptionFilterContext | undefined =
      Reflect.get(this.externalContextCreator, "filtersContextCreator");
    if (typeof filtersContext?.create !== "function") {
      return null;
    }
    const exceptionsHandler = filtersContext.create(
      instance,
      handler,
      moduleRef.token,
      contextId,
      wrapper.id,
    );
    return typeof exceptionsHandler?.next === "function"
      ? exceptionsHandler
      : null;
  }

  /**
   * Whether an exception filter bound to the provider (with `@UseFilters()`
   * or as a request-scoped global filter) is request-scoped, transient, or
   * depends on a request-scoped provider. In the static context, such a
   * filter is a placeholder that is left out.
   * @param wrapper Nest provider wrapper.
   * @returns Whether any filter requires a context to resolve.
   */
  private hasNonStaticFilters(wrapper: InstanceWrapper): boolean {
    return (wrapper.getEnhancersMetadata() ?? []).some(
      (enhancer) =>
        enhancer.subtype === "filter" &&
        (!enhancer.isDependencyTreeStatic() || enhancer.isTransient),
    );
  }

  /**
   * "loadPerContext()" loads the enhancers of a provider after the provider
   * itself, so the filters of a request whose provider could not be
   * instantiated may not exist yet. They are loaded one by one: a filter
   * that cannot be instantiated either (e.g., a filter that depends on the
   * provider that just failed) is then left out by the filter context.
   * @param wrapper Nest provider wrapper.
   * @param contextId Nest dependency injection context.
   */
  private async loadFiltersPerContext(
    wrapper: InstanceWrapper,
    contextId: ContextId,
  ) {
    const filters = (wrapper.getEnhancersMetadata() ?? []).filter(
      (enhancer) => enhancer.subtype === "filter",
    );
    await Promise.allSettled(
      filters.flatMap((filter) =>
        filter.host
          ? [
              this.injector.loadInjectable(
                filter,
                filter.host,
                contextId,
                wrapper,
              ),
            ]
          : [],
      ),
    );
  }

  private registerContextProvider(request: unknown, contextId: ContextId) {
    if (this.coreModuleRef === undefined) {
      let foundModule: Module | null = null;
      for (const [, moduleRef] of this.modulesContainer.entries()) {
        if (moduleRef.metatype?.name === InternalCoreModule.name) {
          foundModule = moduleRef;
          break;
        }
      }
      this.coreModuleRef = foundModule;
    }

    if (!this.coreModuleRef) {
      return;
    }

    const wrapper = this.coreModuleRef.getProviderByKey(REQUEST);
    wrapper.setInstanceByContextId(contextId, {
      instance: contextId.getParent ? contextId.payload : request,
      isResolved: true,
    });
  }

  /**
   * Only singleton fields without Nest enhancers or decorated parameters can run directly.
   * @param instance Instance supplying the implementation.
   * @param methodName Resolver method name.
   * @param options Configuration for this declaration.
   * @returns Whether the callback can run without Nest’s execution pipeline.
   */
  private canUseFastFieldResolver(
    instance: object,
    methodName: string,
    options?: ExternalContextOptions,
  ): boolean {
    // An undefined options object keeps all Nest enhancers on for root handlers.
    if (!options || options.guards || options.filters || options.interceptors) {
      return false;
    }
    const params = Reflect.getMetadata(
      PARAM_ARGS_METADATA,
      instance.constructor,
      methodName,
    );
    return !params || Object.keys(params).length === 0;
  }

  private assignResolverConstructorUniqueId(
    resolverConstructor: any,
    moduleRef: Module,
  ) {
    // eslint-disable-next-line no-prototype-builtins
    if (resolverConstructor.hasOwnProperty(CONTROLLER_ID_KEY)) {
      return;
    }

    moduleRef.assignControllerUniqueId(resolverConstructor);
  }
}
