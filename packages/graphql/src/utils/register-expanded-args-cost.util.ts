import type { GraphQLResolveInfo } from "graphql";

import { EXPANDED_ARGS_COST_RESERVATIONS } from "../graphql.constants.js";

/**
 * Registers the rate limiter for one field execution.
 * @param info - Resolve info supplied to the Apollo field hook.
 * @param reserve - Checks and reserves the cost of the final prepared arguments.
 * @internal
 */
export function registerExpandedArgsCost(
  info: GraphQLResolveInfo,
  reserve: (args: Record<string, unknown>) => Promise<void>,
): void {
  EXPANDED_ARGS_COST_RESERVATIONS.set(info, reserve);
}
