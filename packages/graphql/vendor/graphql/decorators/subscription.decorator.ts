import { SetMetadata, Type } from "@nestjs/common";
import "reflect-metadata";
import { Resolver } from "../enums/resolver.enum.js";
import { SUBSCRIPTION_OPTIONS_METADATA } from "../graphql.constants.js";
import { BaseTypeOptions, ReturnTypeFunc } from "../interfaces/index.js";
import { ResolverTypeMetadata } from "../schema-builder/metadata/index.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { reflectTypeFromMetadata } from "../utils/reflection.utilts.js";
import { addResolverMetadata } from "./resolvers.utils.js";

/**
 * Interface defining options that can be passed to `@Subscription()` decorator.
 *
 * @publicApi
 */
export type SubscriptionOptions<T = any> = BaseTypeOptions<T> & {
  /**
   * Name of the subscription.
   */
  name?: string;
  /**
   * Description of the subscription.
   */
  description?: string;
  /**
   * Subscription deprecation reason (if deprecated).
   */
  deprecationReason?: string;
  /**
   * Filter messages function.
   */
  filter?: (
    payload: any,
    variables: any,
    context: any,
  ) => boolean | Promise<boolean>;
  /**
   * Resolve messages function (to transform payload/message shape).
   */
  resolve?: (
    payload: any,
    args: any,
    context: any,
    info: any,
    // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
  ) => any | Promise<any>;
};

export function Subscription(
  typeFunc: ReturnTypeFunc,
  options: SubscriptionOptions = {},
): MethodDecorator {
  return (
    target: Record<string, any> | Function,
    key?: string,
    descriptor?: any,
  ) => {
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
      };
      TypeMetadataStorage.addSubscriptionMetadata(metadata);
    });
  };
}
