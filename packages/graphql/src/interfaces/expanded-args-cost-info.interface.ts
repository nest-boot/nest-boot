import { RESERVE_EXPANDED_ARGS_COST } from "../graphql.constants.js";

/** Optional cost reservation provided on the active GraphQL field execution. */
export interface ExpandedArgsCostInfo {
  [RESERVE_EXPANDED_ARGS_COST]?: (
    args: Record<string, unknown>,
  ) => Promise<void>;
}
