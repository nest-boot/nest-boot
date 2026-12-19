import { SetMetadata } from "@nestjs/common";

import { Resolver } from "../enums/resolver.enum.js";
import { SUBSCRIPTION_OPTIONS_METADATA } from "../graphql.constants.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import type { SubscriptionOptions } from "../types/subscription-options.type.js";
import { createRootResolverDecorator } from "../utils/create-root-resolver-decorator.util.js";

export const Subscription: RootResolverDecorator<SubscriptionOptions> = (
  typeFunc: ReturnTypeFunc,
  options: SubscriptionOptions = {},
): MethodDecorator => {
  const register = createRootResolverDecorator(
    Resolver.SUBSCRIPTION,
    typeFunc,
    options,
  );
  return (target, key, descriptor) => {
    register(target, key, descriptor);
    SetMetadata(SUBSCRIPTION_OPTIONS_METADATA, options)(
      target,
      key,
      descriptor,
    );
  };
};
