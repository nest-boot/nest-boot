import {
  BillingSubscriptionStatus,
  type NormalizedSubscriptionSnapshot,
} from "@nest-boot/billing";
import type { WaffoPancake } from "@waffo/pancake-ts";

interface WaffoSubscriptionOrderQueryData {
  subscriptionOrder?: {
    id: string;
    buyerEmail?: string | null;
    status: string;
    currentPeriodStart?: string | null;
    currentPeriodEnd?: string | null;
    canceledAt?: string | null;
    subscriptionProduct?: {
      id: string;
      name?: string | null;
    } | null;
  } | null;
}

const SUBSCRIPTION_ORDER_QUERY = `query ($id: String!) {
  subscriptionOrder(id: $id) {
    id
    buyerEmail
    status
    currentPeriodStart
    currentPeriodEnd
    canceledAt
    subscriptionProduct {
      id
      name
    }
  }
}`;

/**
 * Fetches and normalizes a remote Waffo Pancake subscription order via `client.graphql.query`.
 * @param client - Configured `WaffoPancake` SDK client.
 * @param externalSubscriptionId - Waffo subscription order Short ID (`ORD_...`).
 * @returns Normalized subscription snapshot, or `null` if not found.
 */
export async function fetchWaffoSubscription(
  client: WaffoPancake,
  externalSubscriptionId: string,
): Promise<NormalizedSubscriptionSnapshot | null> {
  const response = await client.graphql.query<WaffoSubscriptionOrderQueryData>({
    query: SUBSCRIPTION_ORDER_QUERY,
    variables: { id: externalSubscriptionId },
  });

  const order = response.data?.subscriptionOrder;
  if (!order) {
    return null;
  }

  const status = mapWaffoOrderStatus(order.status);
  const canceledAtIso = order.canceledAt
    ? new Date(order.canceledAt).toISOString()
    : undefined;

  return {
    externalSubscriptionId: order.id,
    customerEmail: order.buyerEmail ?? undefined,
    externalProductId: order.subscriptionProduct?.id,
    status,
    currentPeriodStart: order.currentPeriodStart
      ? new Date(order.currentPeriodStart).toISOString()
      : undefined,
    currentPeriodEnd: order.currentPeriodEnd
      ? new Date(order.currentPeriodEnd).toISOString()
      : undefined,
    cancelAtPeriodEnd: order.status === "canceling",
    canceledAt: canceledAtIso,
    endedAt:
      status === BillingSubscriptionStatus.CANCELED ? canceledAtIso : undefined,
    providerMetadata: {
      waffoOrderStatus: order.status,
      productName: order.subscriptionProduct?.name ?? undefined,
    },
  };
}

/**
 * Maps a Waffo subscription order status string onto `BillingSubscriptionStatus`.
 * @param orderStatus - Waffo GraphQL subscription order status.
 * @returns Normalized billing subscription status.
 */
function mapWaffoOrderStatus(orderStatus: string): BillingSubscriptionStatus {
  switch (orderStatus) {
    case "active":
    case "canceling":
      return BillingSubscriptionStatus.ACTIVE;
    case "past_due":
      return BillingSubscriptionStatus.PAST_DUE;
    case "canceled":
    case "closed":
      return BillingSubscriptionStatus.CANCELED;
    case "expired":
    case "pending":
    default:
      return BillingSubscriptionStatus.EXPIRED;
  }
}
