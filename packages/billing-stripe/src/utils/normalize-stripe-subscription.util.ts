import {
  BillingSubscriptionStatus,
  type NormalizedSubscriptionSnapshot,
} from "@nest-boot/billing";
import type Stripe from "stripe";

/**
 * Normalizes a `Stripe.Subscription` resource into a provider-agnostic `NormalizedSubscriptionSnapshot`.
 * @param subscription - Stripe subscription object.
 * @returns Normalized subscription snapshot.
 */
export function normalizeStripeSubscription(
  subscription: Stripe.Subscription,
): NormalizedSubscriptionSnapshot {
  const metadata = extractStripeMetadata(subscription.metadata);
  const primaryItem = subscription.items?.data?.[0];
  const externalCustomerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id;

  return {
    externalSubscriptionId: subscription.id,
    externalCustomerId,
    externalProductId: primaryItem?.price?.id ?? metadata.externalProductId,
    status: mapStripeSubscriptionStatus(subscription.status),
    currentPeriodStart: primaryItem?.current_period_start
      ? new Date(primaryItem.current_period_start * 1000).toISOString()
      : undefined,
    currentPeriodEnd: primaryItem?.current_period_end
      ? new Date(primaryItem.current_period_end * 1000).toISOString()
      : undefined,
    trialEndsAt: subscription.trial_end
      ? new Date(subscription.trial_end * 1000).toISOString()
      : undefined,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    canceledAt: subscription.canceled_at
      ? new Date(subscription.canceled_at * 1000).toISOString()
      : undefined,
    endedAt: subscription.ended_at
      ? new Date(subscription.ended_at * 1000).toISOString()
      : undefined,
    metadata,
    providerMetadata: {
      stripeStatus: subscription.status,
    },
  };
}

/**
 * Maps a Stripe subscription lifecycle status onto `BillingSubscriptionStatus`.
 * @param status - Raw Stripe subscription status.
 * @returns Normalized billing subscription status.
 */
function mapStripeSubscriptionStatus(
  status: Stripe.Subscription.Status,
): BillingSubscriptionStatus {
  switch (status) {
    case "trialing":
      return BillingSubscriptionStatus.TRIALING;
    case "active":
      return BillingSubscriptionStatus.ACTIVE;
    case "past_due":
    case "unpaid":
      return BillingSubscriptionStatus.PAST_DUE;
    case "paused":
      return BillingSubscriptionStatus.PAUSED;
    case "canceled":
      return BillingSubscriptionStatus.CANCELED;
    case "incomplete":
    case "incomplete_expired":
    default:
      return BillingSubscriptionStatus.EXPIRED;
  }
}

/**
 * Copies string entries from a nullable Stripe metadata dictionary.
 * @param raw - Stripe metadata object.
 * @returns Clean string-to-string metadata record.
 */
function extractStripeMetadata(
  raw: Stripe.Metadata | null | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) {
    return out;
  }
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      out[key] = value;
    }
  }
  return out;
}
