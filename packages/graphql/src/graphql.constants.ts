import type { GraphQLResolveInfo } from "graphql";

// Apollo and the field resolver share the same info for one invocation.
export const PREPARED_FIELD_ARGS = new WeakMap<
  GraphQLResolveInfo,
  Record<string, unknown>
>();
export const PREPARED_ARGS_EXTENSION = "nestBootPreparedArgs";
