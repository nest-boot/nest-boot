import type { GraphQLResolveInfo } from "graphql";

import { SUBSCRIPTION_COST_HANDLERS } from "../graphql.constants.js";

/**
 * Registers a reservation handler for events on one subscription.
 * @param context - GraphQL context shared by the events.
 * @param handler - Reserves the additional cost of an expanded field.
 * @internal
 */
export function setSubscriptionCostReservationHandler(
  context: object,
  handler: (
    info: GraphQLResolveInfo,
    args: Record<string, unknown>,
    expanded: Record<string, unknown>,
  ) => Promise<void>,
): void {
  SUBSCRIPTION_COST_HANDLERS.set(context, handler);
}
