import "reflect-metadata";
import {
  RESOLVER_NAME_METADATA,
  RESOLVER_PROPERTY_METADATA,
  RESOLVER_TYPE_METADATA,
} from "../graphql.constants.js";
import { ResolverMetadata } from "../interfaces/resolver-metadata.interface.js";

export interface ExtractedResolverMetadata extends ResolverMetadata {
  isPropertyResolver: boolean;
  /** The class of the instance the handler was found on. */
  target: Function;
  /** The class whose prototype declares the handler method. */
  declaredOn: Function;
}

export function extractMetadata(
  instance: Record<string, any>,
  prototype: any,
  methodName: string,
): ExtractedResolverMetadata {
  const callback = prototype[methodName];
  const methodResolverType = Reflect.getMetadata(
    RESOLVER_TYPE_METADATA,
    callback,
  );
  const resolverType =
    methodResolverType ||
    Reflect.getMetadata(RESOLVER_TYPE_METADATA, instance.constructor);
  const isPropertyResolver = !!Reflect.getMetadata(
    RESOLVER_PROPERTY_METADATA,
    callback,
  );

  const resolverName = Reflect.getMetadata(RESOLVER_NAME_METADATA, callback);
  if (!resolverType || (!methodResolverType && !isPropertyResolver))
    return null;
  return {
    type: resolverType,
    methodName,
    name: resolverName || methodName,
    isPropertyResolver,
    target: instance.constructor,
    declaredOn: getDeclaringClass(prototype, methodName),
  };
}

function getDeclaringClass(prototype: any, methodName: string): Function {
  let current = prototype;
  while (
    current &&
    !Object.prototype.hasOwnProperty.call(current, methodName)
  ) {
    current = Object.getPrototypeOf(current);
  }
  return current?.constructor;
}
