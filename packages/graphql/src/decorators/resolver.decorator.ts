import type { Abstract } from "@nestjs/common";
import { SetMetadata, Type } from "@nestjs/common";
import { ENTRY_PROVIDER_WATERMARK } from "@nestjs/common/constants.js";

import type { ResolverOptions } from "../interfaces/resolver-options.interface.js";
import { UndefinedResolverTypeError } from "../schema-builder/errors/undefined-resolver-type.error.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { ResolverTypeFn } from "../types/resolver-type-fn.type.js";
import { addResolverMetadata } from "../utils/add-resolver-metadata.util.js";

/**
 * Keep the original callback for schema builds, including inherited resolvers.
 * @param type Class or deferred reference supplied to the decorator.
 * @param target Decorated class or prototype.
 * @returns The type reference for the resolver.
 */
function getResolverTypeFn(
  type: Abstract<object> | ResolverTypeFn | undefined,
  target: object,
): ResolverTypeFn {
  if (!type) {
    return () => {
      throw new UndefinedResolverTypeError((target as Abstract<object>).name);
    };
  }
  return type.prototype ? () => type : (type as ResolverTypeFn);
}

/**
 * Object resolver decorator.
 * @param nameOrTypeOrOptions Resolver name, type reference, type function or options.
 * @param options Configuration for this declaration.
 * @returns Decorator registering the resolver.
 */
export function Resolver(
  nameOrTypeOrOptions?:
    | string
    | ResolverTypeFn
    | Type
    | Abstract<object>
    | ResolverOptions,
  options?: ResolverOptions,
): MethodDecorator & ClassDecorator {
  return (
    target: object | Abstract<object>,
    key?: string | symbol,
    descriptor?: any,
  ) => {
    // On a method, mark the class that declares it: Nest binds the request
    // or transient-scoped global enhancers to entry providers only
    SetMetadata(
      ENTRY_PROVIDER_WATERMARK,
      true,
    )(typeof target === "function" ? target : target.constructor);

    const [type, resolverOptions] =
      typeof nameOrTypeOrOptions === "object" && nameOrTypeOrOptions !== null
        ? ([undefined, nameOrTypeOrOptions] as const)
        : ([nameOrTypeOrOptions, options] as const);

    if (typeof type === "string") {
      if (type) {
        addResolverMetadata(undefined, type, target, key, descriptor);
      }
      return;
    }

    const typeFn = getResolverTypeFn(type, target);
    const parent = type && typeFn();
    if (parent) {
      const name =
        TypeMetadataStorage.getObjectTypeMetadataByTarget(
          parent as Type<unknown>,
        )?.name ??
        TypeMetadataStorage.getInterfaceMetadataByTarget(parent)?.name ??
        parent.name;
      addResolverMetadata(undefined, name, target, key, descriptor);
    }
    LazyMetadataStorage.store(target, () => {
      TypeMetadataStorage.addResolverMetadata({
        target: target as Abstract<object>,
        typeFn,
        isAbstract: resolverOptions?.isAbstract ?? false,
      });
    });
  };
}
