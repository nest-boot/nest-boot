import { Resolver } from "../enums/resolver.enum.js";
import { ROOT_TYPE_NAMES } from "../graphql.constants.js";
import type { ResolverTypeMetadata } from "../schema-builder/interfaces/resolver-type-metadata.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { QueryOptions } from "../types/query-options.type.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import { addResolverMetadata } from "./add-resolver-metadata.util.js";
import { reflectTypeFromMetadata } from "./reflect-type-from-metadata.util.js";

/**
 * Register a root handler with Nest and defer its field definition until schema generation.
 * @param operation GraphQL operation kind.
 * @param typeFunc Field return type.
 * @param options Field options shared by the root operations.
 * @returns Decorator for the resolver method.
 */
export function createRootResolverDecorator(
  operation: Resolver,
  typeFunc: ReturnTypeFunc,
  options: QueryOptions,
): MethodDecorator {
  return (target, propertyKey, descriptor) => {
    const key = String(propertyKey);
    addResolverMetadata(
      ROOT_TYPE_NAMES[operation],
      options.name,
      target,
      key,
      descriptor,
    );
    LazyMetadataStorage.store(target.constructor, () => {
      const { typeFn, options: returnTypeOptions } = reflectTypeFromMetadata({
        metadataKey: "design:returntype",
        prototype: target,
        propertyKey: key,
        explicitTypeFn: typeFunc,
        typeOptions: options,
      });
      const metadata: ResolverTypeMetadata = {
        methodName: key,
        schemaName: options.name ?? key,
        target: target.constructor,
        typeFn,
        returnTypeOptions,
        description: options.description,
        deprecationReason: options.deprecationReason,
        cost: options.cost,
        listSize: options.listSize,
      };
      switch (operation) {
        case Resolver.QUERY:
          TypeMetadataStorage.addQueryMetadata(metadata);
          break;
        case Resolver.MUTATION:
          TypeMetadataStorage.addMutationMetadata(metadata);
          break;
        case Resolver.SUBSCRIPTION:
          TypeMetadataStorage.addSubscriptionMetadata(metadata);
          break;
      }
    });
  };
}
