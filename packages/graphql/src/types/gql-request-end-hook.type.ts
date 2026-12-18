import type { GqlRequestEndHookContext } from "../interfaces/gql-request-end-hook-context.interface.js";

export type GqlRequestEndHook = (
  context: GqlRequestEndHookContext,
) => void | Promise<void>;
