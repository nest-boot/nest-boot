import type { Abstract } from "@nestjs/common";

import {
  RESOLVER_NAME_METADATA,
  RESOLVER_PROPERTY_METADATA,
  RESOLVER_TYPE_METADATA,
} from "../graphql.constants.js";
import type { ExtractedResolverMetadata } from "../interfaces/extracted-resolver-metadata.interface.js";

/**
 * @param instance Instance supplying the implementation.
 * @param prototype Prototype declaring the method.
 * @param methodName Resolver method name.
 * @returns Resolver method metadata or null for ordinary methods.
 */
export function extractMetadata(
  instance: Record<string, any>,
  prototype: any,
  methodName: string,
): ExtractedResolverMetadata | null {
  const callback = prototype[methodName];
  const methodResolverType = Reflect.getMetadata(
    RESOLVER_TYPE_METADATA,
    callback,
  );
  const resolverType =
    methodResolverType ??
    Reflect.getMetadata(RESOLVER_TYPE_METADATA, instance.constructor);
  const isPropertyResolver = !!Reflect.getMetadata(
    RESOLVER_PROPERTY_METADATA,
    callback,
  );

  const resolverName = Reflect.getMetadata(RESOLVER_NAME_METADATA, callback);
  if (!resolverType || (!methodResolverType && !isPropertyResolver)) {
    return null;
  }
  return {
    type: resolverType,
    methodName,
    name: resolverName ?? methodName,
    isPropertyResolver,
    target: instance.constructor,
    declaredOn: getDeclaringClass(prototype, methodName),
  };
}

/**
 * @param prototype Prototype declaring the method.
 * @param methodName Resolver method name.
 * @returns Class defining the method.
 */
function getDeclaringClass(
  prototype: any,
  methodName: string,
): Abstract<object> {
  let current = prototype;
  while (
    current &&
    !Object.prototype.hasOwnProperty.call(current, methodName)
  ) {
    current = Object.getPrototypeOf(current);
  }
  return current?.constructor;
}
