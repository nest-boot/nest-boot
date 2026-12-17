import type { GraphQLResolveInfo } from "graphql";

// Apollo and the resolver share one info object per field execution, including aliases.
export const FIELD_COST_RESERVATION_HANDLERS = new WeakMap<
  GraphQLResolveInfo,
  (args: Record<string, unknown>) => Promise<boolean> | Promise<void>
>();

export const PREPARED_ARGS_EXTENSION = "nestBootPreparedArgs";
