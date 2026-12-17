import { Type } from "@nestjs/common";
import "reflect-metadata";
import { Resolver } from "../enums/resolver.enum.js";
import { Complexity } from "../interfaces/index.js";
import { BaseTypeOptions } from "../interfaces/base-type-options.interface.js";
import { ReturnTypeFunc } from "../interfaces/return-type-func.interface.js";
import { ResolverTypeMetadata } from "../schema-builder/metadata/index.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { reflectTypeFromMetadata } from "../utils/reflection.utilts.js";
import { addResolverMetadata } from "./resolvers.utils.js";

/**
 * Interface defining options that can be passed to `@Mutation()` decorator.
 *
 * @publicApi
 */
export type MutationOptions<T = any> = BaseTypeOptions<T> & {
  /**
   * Name of the mutation.
   */
  name?: string;
  /**
   * Description of the mutation.
   */
  description?: string;
  /**
   * Mutation deprecation reason (if deprecated).
   */
  deprecationReason?: string;
  /**
   * Mutation complexity options.
   */
  complexity?: Complexity;
};

export function Mutation(
  typeFunc: ReturnTypeFunc,
  options: MutationOptions = {},
): MethodDecorator {
  return (target: object | Function, key?: string, descriptor?: any) => {
    addResolverMetadata(
      Resolver.MUTATION,
      options.name,
      target,
      key,
      descriptor,
    );

    LazyMetadataStorage.store(target.constructor as Type<unknown>, () => {
      const { typeFn, options: typeOptions } = reflectTypeFromMetadata({
        metadataKey: "design:returntype",
        prototype: target,
        propertyKey: key,
        explicitTypeFn: typeFunc,
        typeOptions: options,
      });
      const metadata: ResolverTypeMetadata = {
        methodName: key,
        schemaName: options.name || key,
        target: target.constructor,
        typeFn,
        returnTypeOptions: typeOptions,
        description: options.description,
        deprecationReason: options.deprecationReason,
        complexity: options.complexity,
      };
      TypeMetadataStorage.addMutationMetadata(metadata);
    });
  };
}
