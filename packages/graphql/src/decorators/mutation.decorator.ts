import { Resolver } from "../enums/resolver.enum.js";
import type { ResolverTypeMetadata } from "../schema-builder/interfaces/resolver-type-metadata.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { MutationOptions } from "../types/mutation-options.type.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import { addResolverMetadata } from "../utils/add-resolver-metadata.util.js";
import { defaultComplexityForField } from "../utils/default-complexity-for-field.util.js";
import { reflectTypeFromMetadata } from "../utils/reflect-type-from-metadata.util.js";
import { Extensions } from "./extensions.decorator.js";

export const Mutation: RootResolverDecorator<MutationOptions> = (
  typeFunc: ReturnTypeFunc,
  options: MutationOptions = {},
): MethodDecorator => {
  return (target, propertyKey, descriptor) => {
    const key = String(propertyKey);
    addResolverMetadata(
      Resolver.MUTATION,
      options.name,
      target,
      key,
      descriptor,
    );

    LazyMetadataStorage.store(target.constructor, () => {
      const { typeFn, options: typeOptions } = reflectTypeFromMetadata({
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
        returnTypeOptions: typeOptions,
        description: options.description,
        deprecationReason: options.deprecationReason,
        complexity: options.complexity,
      };
      TypeMetadataStorage.addMutationMetadata(metadata);
    });
    defaultComplexityForField(typeFunc)(target, key);
    if (options.mutationComplexity !== undefined) {
      Extensions({ mutationComplexity: options.mutationComplexity })(
        target,
        key,
      );
    }
  };
};
