import { SUBSCRIPTION_COST_HANDLERS } from "../graphql.constants.js";
import type { SubscriptionFieldReservation } from "../types/subscription-field-reservation.type.js";

/**
 * Registers a reservation handler for events on one subscription.
 * @param context - GraphQL context shared by the events.
 * @param handler - Reserves the event cost and returns its handler for expanded fields.
 * @internal
 */
export function setSubscriptionCostReservationHandler(
  context: object,
  handler: () => Promise<SubscriptionFieldReservation>,
): void {
  SUBSCRIPTION_COST_HANDLERS.set(context, handler);
}
