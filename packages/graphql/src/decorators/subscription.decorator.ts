import { SetMetadata } from "@nestjs/common";

import { Resolver } from "../enums/resolver.enum.js";
import { SUBSCRIPTION_OPTIONS_METADATA } from "../graphql.constants.js";
import type { ResolverTypeMetadata } from "../schema-builder/interfaces/resolver-type-metadata.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import type { SubscriptionOptions } from "../types/subscription-options.type.js";
import { addResolverMetadata } from "../utils/add-resolver-metadata.util.js";
import { defaultComplexityForField } from "../utils/default-complexity-for-field.util.js";
import { reflectTypeFromMetadata } from "../utils/reflect-type-from-metadata.util.js";

export const Subscription: RootResolverDecorator<SubscriptionOptions> = (
  typeFunc: ReturnTypeFunc,
  options: SubscriptionOptions = {},
): MethodDecorator => {
  return (target, propertyKey, descriptor) => {
    const key = String(propertyKey);
    addResolverMetadata(
      Resolver.SUBSCRIPTION,
      options.name,
      target,
      key,
      descriptor,
    );
    SetMetadata(SUBSCRIPTION_OPTIONS_METADATA, options)(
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
      TypeMetadataStorage.addSubscriptionMetadata(metadata);
    });
    defaultComplexityForField(typeFunc)(target, key);
  };
};
