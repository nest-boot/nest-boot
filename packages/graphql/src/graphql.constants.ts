import type { GraphQLResolveInfo } from "graphql";

import type { SubscriptionExecutionHooks } from "./interfaces/subscription-execution-hooks.interface.js";

// Apollo and the resolver share one info object per field execution, including aliases.
export const FIELD_COST_RESERVATION_HANDLERS = new WeakMap<
  GraphQLResolveInfo,
  (args: Record<string, unknown>) => Promise<void>
>();

export const PREPARED_ARGS_EXTENSION = "nestBootPreparedArgs";

// graphql-js executes subscription events outside Apollo's field hooks.
export const SUBSCRIPTION_EXECUTION_HOOKS = new WeakMap<
  object,
  SubscriptionExecutionHooks
>();
