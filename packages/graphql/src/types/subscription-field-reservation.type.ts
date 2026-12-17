import type { GraphQLResolveInfo } from "graphql";

/** Reserves any additional cost from argument expansion within a single event. */
export type SubscriptionFieldReservation = (
  info: GraphQLResolveInfo,
  args: Record<string, unknown>,
  expanded: Record<string, unknown>,
) => Promise<void>;
