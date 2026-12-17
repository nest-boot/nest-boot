import type { GraphQLResolveInfo } from "graphql";

// Apollo and the resolver share one info object per field execution, including aliases.
export const FIELD_COST_RESERVATION_HANDLERS = new WeakMap<
  GraphQLResolveInfo,
  (args: Record<string, unknown>) => Promise<void>
>();

export const PREPARED_ARGS_EXTENSION = "nestBootPreparedArgs";

// graphql-js executes subscription events outside Apollo's field hooks.
export const SUBSCRIPTION_COST_HANDLERS = new WeakMap<
  object,
  (
    info: GraphQLResolveInfo,
    args: Record<string, unknown>,
    expanded: Record<string, unknown>,
  ) => Promise<void>
>();
