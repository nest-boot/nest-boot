import type { GraphQLResolveInfo } from "graphql";

import { FIELD_COST_RESERVATION_HANDLERS } from "../graphql.constants.js";

/**
 * Sets the cost reservation handler for one field execution.
 * @param info - Resolve info supplied to the Apollo field hook.
 * @param handler - Checks and reserves the cost of the final prepared arguments.
 * @internal
 */
export function setFieldCostReservationHandler(
  info: GraphQLResolveInfo,
  handler: (args: Record<string, unknown>) => Promise<void>,
): void {
  FIELD_COST_RESERVATION_HANDLERS.set(info, handler);
}
