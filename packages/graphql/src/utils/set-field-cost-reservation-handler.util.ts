import type { GraphQLResolveInfo } from "graphql";

import { FIELD_COST_RESERVATION_HANDLERS } from "../graphql.constants.js";

/**
 * Sets the cost reservation handler for one field execution.
 * @param info - Resolve info supplied to the Apollo field hook.
 * @param handler - Reserves the prepared cost. Return false to cancel a field after settlement.
 * @internal
 */
export function setFieldCostReservationHandler(
  info: GraphQLResolveInfo,
  handler: (args: Record<string, unknown>) => Promise<boolean> | Promise<void>,
): void {
  FIELD_COST_RESERVATION_HANDLERS.set(info, handler);
}
