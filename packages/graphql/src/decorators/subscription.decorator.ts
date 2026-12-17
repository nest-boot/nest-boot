import {
  type ReturnTypeFunc,
  Subscription as NestSubscription,
  type SubscriptionOptions as NestSubscriptionOptions,
} from "#engine/graphql/index.js";

import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import { rootFieldWithDefaultComplexity } from "../utils/root-field-with-default-complexity.util.js";

export const Subscription: RootResolverDecorator<NestSubscriptionOptions> = (
  typeFunc: ReturnTypeFunc,
  options?: NestSubscriptionOptions,
) => rootFieldWithDefaultComplexity(NestSubscription, typeFunc, options);
