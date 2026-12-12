import type { GraphQLResolveInfo } from "graphql";

export const GRAPHQL_RUNTIME_MODE = Symbol("GraphQLRuntimeMode");
export const MODULE_OPTIONS_TOKEN = Symbol("GRAPHQL_MODULE_OPTIONS");

// Apollo and the resolver share one info object per field execution, including aliases.
export const EXPANDED_ARGS_COST_RESERVATIONS = new WeakMap<
  GraphQLResolveInfo,
  (args: Record<string, unknown>) => Promise<void>
>();

export const PREPARED_ARGS_EXTENSION = "nestBootPreparedArgs";
