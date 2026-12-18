import type { GqlRequestStartHookContext } from "../interfaces/gql-request-start-hook-context.interface.js";

export type GqlRequestStartHook = (
  context: GqlRequestStartHookContext,
) => unknown;
