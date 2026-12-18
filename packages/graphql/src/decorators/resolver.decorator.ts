import type { Abstract } from "@nestjs/common";
import { SetMetadata, Type } from "@nestjs/common";
import { ENTRY_PROVIDER_WATERMARK } from "@nestjs/common/constants.js";
import { isFunction, isString } from "@nestjs/common/utils/shared.utils.js";

import type { ResolverOptions } from "../interfaces/resolver-options.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { ResolverTypeFn } from "../types/resolver-type-fn.type.js";
import { addResolverMetadata } from "../utils/add-resolver-metadata.util.js";
import { getClassName } from "../utils/get-class-name.util.js";
import { getClassOrUndefined } from "../utils/get-class-or-undefined.util.js";
import { getResolverTypeFn } from "../utils/get-resolver-type-fn.util.js";

/**
 * Extracts the name property set through the `@ObjectType()` decorator (if specified)
 * @param nameOrType type reference
 * @returns Declared schema name, if available.
 */
function getObjectOrInterfaceTypeNameIfExists(
  nameOrType: Abstract<object>,
): string | undefined {
  const ctor = getClassOrUndefined(nameOrType);
  if (!ctor) {
    return undefined;
  }
  const objectMetadata =
    TypeMetadataStorage.getObjectTypeMetadataByTarget(ctor);
  if (!objectMetadata) {
    const interfaceMetadata =
      TypeMetadataStorage.getInterfaceMetadataByTarget(ctor);
    if (!interfaceMetadata) {
      return;
    }
    return interfaceMetadata.name;
  }
  return objectMetadata.name;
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

    const [nameOrType, resolverOptions] =
      typeof nameOrTypeOrOptions === "object" && nameOrTypeOrOptions !== null
        ? [undefined, nameOrTypeOrOptions]
        : [nameOrTypeOrOptions as string | ResolverTypeFn | Type, options];

    let name = nameOrType && getClassName(nameOrType);

    if (isFunction(nameOrType)) {
      const objectName = getObjectOrInterfaceTypeNameIfExists(
        nameOrType as Abstract<object>,
      );

      objectName && (name = objectName);
    }
    if (name) {
      // Without a type, the one inherited from a parent resolver class (if
      // any) must remain in effect rather than be shadowed by "undefined"
      addResolverMetadata(undefined, name, target, key, descriptor);
    }

    if (!isString(nameOrType)) {
      LazyMetadataStorage.store(target, () => {
        const typeFn = getResolverTypeFn(
          nameOrType,
          target as Abstract<object>,
        );

        TypeMetadataStorage.addResolverMetadata({
          target: target as Abstract<object>,
          typeFn: typeFn,
          isAbstract: resolverOptions?.isAbstract ?? false,
        });
      });
    }
  };
}
