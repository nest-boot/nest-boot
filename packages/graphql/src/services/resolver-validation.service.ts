import { Inject, Injectable, Type } from "@nestjs/common";
import {
  EXCEPTION_FILTERS_METADATA,
  GUARDS_METADATA,
  INTERCEPTORS_METADATA,
  PIPES_METADATA,
} from "@nestjs/common/constants.js";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import { ApplicationConfig, MetadataScanner, ModuleRef } from "@nestjs/core";
import { InstanceWrapper } from "@nestjs/core/injector/instance-wrapper.js";
import { Module } from "@nestjs/core/injector/module.js";

import { Resolver } from "../enums/resolver.enum.js";
import {
  GRAPHQL_MODULE_OPTIONS,
  PARAM_ARGS_METADATA,
} from "../graphql.constants.js";
import type { ExtractedResolverMetadata } from "../interfaces/extracted-resolver-metadata.interface.js";
import type { GraphQLModuleOptions } from "../interfaces/graphql-module-options.interface.js";
import { extractMetadata } from "../utils/extract-metadata.util.js";

const ROOT_RESOLVER_TYPES = new Set<string>([
  Resolver.MUTATION,
  Resolver.QUERY,
  Resolver.SUBSCRIPTION,
]);

@Injectable()
export class ResolverValidationService {
  constructor(
    private readonly metadataScanner: MetadataScanner,
    @Inject(GRAPHQL_MODULE_OPTIONS)
    private readonly gqlOptions: GraphQLModuleOptions | null,
    private readonly moduleRef: ModuleRef,
  ) {}
  getContextOptions(resolver: ExtractedResolverMetadata) {
    // Root handlers and fields on root-named types keep all Nest enhancers.
    if (
      !resolver.isPropertyResolver ||
      ROOT_RESOLVER_TYPES.has(resolver.type)
    ) {
      return undefined;
    }
    const enhancers = this.gqlOptions?.fieldResolverEnhancers ?? [];
    return {
      filters: enhancers.includes("filters"),
      guards: enhancers.includes("guards"),
      interceptors: enhancers.includes("interceptors"),
    };
  }

  /**
   * `ExternalContextCreator` silently leaves out an enhancer it cannot
   * resolve, so a handler would run without guards, interceptors, pipes or
   * filters it declares. Fail at startup instead when:
   * - an enhancer is referenced by class, but Nest did not register it for
   *   the provider: it does so when scanning a module, only for providers
   *   declared as a class (directly or through `useClass`), and not for those
   *   created with `useFactory` or `useValue`;
   * - a request or transient-scoped global enhancer applies, but the provider
   *   is not an entry provider, the only ones Nest binds those enhancers to.
   *   A provider is one when the class, the token or the `useClass` class of
   *   the provider is decorated with `@Resolver()`.
   * @param instance Instance supplying the implementation.
   * @param prototype Prototype declaring the method.
   * @param wrapper Nest provider wrapper.
   * @param moduleRef Module that owns the provider.
   * @param resolvers Resolver classes used by this schema.
   */
  assertEnhancersCanRun(
    instance: object,
    prototype: any,
    wrapper: InstanceWrapper,
    moduleRef: Module,
    resolvers: ExtractedResolverMetadata[],
  ) {
    const providerName = String(wrapper.name);
    const className = instance.constructor.name;
    const enabledKeys = new Set<string>();

    for (const resolver of resolvers) {
      const { methodName } = resolver;
      const contextOptions = this.getContextOptions(resolver);
      const params: { pipes?: unknown[] }[] = Object.values(
        Reflect.getMetadata(
          PARAM_ARGS_METADATA,
          instance.constructor,
          methodName,
        ) ?? {},
      );
      // The kinds of enhancers that run for the handler
      const keys = [
        (!contextOptions || contextOptions.guards) && GUARDS_METADATA,
        (!contextOptions || contextOptions.interceptors) &&
          INTERCEPTORS_METADATA,
        (!contextOptions || contextOptions.filters) &&
          EXCEPTION_FILTERS_METADATA,
        params.length > 0 && PIPES_METADATA,
      ].filter(Boolean) as string[];

      const enhancers: unknown[] = keys
        .flatMap((key) => {
          enabledKeys.add(key);
          return [
            ...(Reflect.getMetadata(key, instance.constructor) ?? []),
            ...(Reflect.getMetadata(key, prototype[methodName]) ?? []),
          ];
        })
        .concat(params.flatMap((param) => param.pipes ?? []));

      const unresolved = enhancers.filter(
        (enhancer) =>
          isFunction(enhancer) &&
          !this.isEnhancerBound(enhancer as Type, wrapper, moduleRef),
      ) as Type[];
      if (unresolved.length > 0) {
        const names = [...new Set(unresolved.map(({ name }) => `"${name}"`))];
        throw new Error(
          `The "${className}.${methodName}" GraphQL handler of the "${providerName}" provider references ${names.join(
            ", ",
          )} by class, but Nest did not register ${
            names.length > 1 ? "these enhancers" : "this enhancer"
          } for the provider, so ${
            names.length > 1 ? "they" : "it"
          } would never run. ` +
            `Nest registers the enhancers referenced by class only for providers declared as a class: register the resolver as "${className}" or with "useClass: ${className}" instead of "useFactory" or "useValue", or pass enhancer instances instead of classes.`,
        );
      }
    }

    const isEntryProvider = moduleRef.entryProviders.includes(wrapper);
    if (isEntryProvider) {
      return;
    }
    const config = this.moduleRef.get(ApplicationConfig, { strict: false });
    const [scopedEnhancer] = [
      ...(enabledKeys.has(GUARDS_METADATA)
        ? config.getGlobalRequestGuards()
        : []),
      ...(enabledKeys.has(INTERCEPTORS_METADATA)
        ? config.getGlobalRequestInterceptors()
        : []),
      ...(enabledKeys.has(PIPES_METADATA)
        ? config.getGlobalRequestPipes()
        : []),
      ...(enabledKeys.has(EXCEPTION_FILTERS_METADATA)
        ? config.getGlobalRequestFilters()
        : []),
    ];
    if (scopedEnhancer) {
      throw new Error(
        `The "${providerName}" provider of the "${
          moduleRef.name
        }" module hosts GraphQL handlers but is not an entry provider, so the request or transient-scoped global enhancer "${
          scopedEnhancer.metatype?.name ?? String(scopedEnhancer.name)
        }" would not run for them. ` +
          `Decorate the "${className}" class with "@Resolver()" and register it in the "providers" of the module as "${className}", with "useClass: ${className}", or with "${className}" as the token.`,
      );
    }
  }

  /**
   * A provider created with `useFactory` has no instance at startup when it is
   * not static: Nest only calls its factory per request (or per consumer),
   * and, unlike for a provider declared as a class, creates no placeholder
   * from the prototype. That is the case when the provider is request or
   * transient-scoped, when its factory injects a request-scoped provider and,
   * for an entry provider (see `assertEnhancersCanRun()`), when a
   * request-scoped global enhancer is registered. Its handlers could then not
   * be bound, and the fields they resolve (and guard) would be missing or
   * served by the default resolver. Fail at startup instead when the class
   * the provider is registered under declares some.
   * @param wrapper Nest provider wrapper.
   * @param moduleRef Module that owns the provider.
   */
  assertHandlersCanBeBound(wrapper: InstanceWrapper, moduleRef: Module) {
    const { token } = wrapper;
    if (
      !wrapper.isFactory ||
      // An alias ("useExisting") points to a provider checked on its own
      wrapper.isAlias ||
      !isFunction(token) ||
      !token.prototype ||
      // The factory of a static provider ran: it returned "null" or "undefined"
      (wrapper.isDependencyTreeStatic() && !wrapper.isTransient)
    ) {
      return;
    }
    const { prototype } = token;
    const methodName = this.metadataScanner
      .getAllMethodNames(prototype)
      .find((name) => extractMetadata(prototype, prototype, name));
    if (methodName) {
      throw new Error(
        `The "${String(wrapper.name)}" provider of the "${
          moduleRef.name
        }" module declares GraphQL handlers (e.g., "${
          token.name
        }.${methodName}"), but it is created with "useFactory" and is not static: it is request or transient-scoped, depends on a request-scoped provider, or a request-scoped global enhancer applies to it. Nest does not create such a provider at startup, so its handlers could not be bound and would be left out. ` +
          `Register the resolver as "${token.name}" or with "useClass: ${token.name}" instead of "useFactory".`,
      );
    }
  }

  /**
   * Whether `ExternalContextCreator` finds an instance of the enhancer for a
   * handler of the provider: it looks it up in the module of the provider,
   * where Nest registered it either for this provider (and so created the
   * instances it needs, whatever its scope) or, if it is static, for another
   * provider of the module.
   * @param enhancer Guard, interceptor or filter to check.
   * @param wrapper Nest provider wrapper.
   * @param moduleRef Module that owns the provider.
   * @returns Whether the enhancer is bound to the resolver.
   */
  private isEnhancerBound(
    enhancer: Type,
    wrapper: InstanceWrapper,
    moduleRef: Module,
  ): boolean {
    const enhancerWrapper = moduleRef.injectables.get(enhancer);
    if (!enhancerWrapper) {
      return false;
    }
    return (
      wrapper.getEnhancersMetadata()?.includes(enhancerWrapper) ||
      (enhancerWrapper.isDependencyTreeStatic() && !enhancerWrapper.isTransient)
    );
  }
}
