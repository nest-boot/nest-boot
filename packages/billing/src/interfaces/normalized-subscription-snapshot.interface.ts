import type { BillingSubscriptionStatus } from "../enums/billing-subscription-status.enum.js";

/** Normalized snapshot of a remote subscription returned by a driver or webhook event. */
export interface NormalizedSubscriptionSnapshot {
  /** Provider subscription identifier. */
  readonly externalSubscriptionId: string;
  /** Optional provider customer identifier. */
  readonly externalCustomerId?: string;
  /** Optional customer email. */
  readonly customerEmail?: string;
  /** Optional provider price or product identifier. */
  readonly externalProductId?: string;
  /** Normalized subscription lifecycle status. */
  readonly status: BillingSubscriptionStatus;
  /** ISO-8601 UTC string for the start of the active billing period. */
  readonly currentPeriodStart?: string;
  /** ISO-8601 UTC string for the end of the active billing period. */
  readonly currentPeriodEnd?: string;
  /** ISO-8601 UTC string when an active trial ends. */
  readonly trialEndsAt?: string;
  /** Whether the subscription is scheduled to terminate at the end of the current period. */
  readonly cancelAtPeriodEnd?: boolean;
  /** ISO-8601 UTC string when cancellation was requested or finalized. */
  readonly canceledAt?: string;
  /** ISO-8601 UTC string when the subscription ended permanently. */
  readonly endedAt?: string;
  /** Raw provider metadata key-value pairs attached to the subscription or order. */
  readonly metadata?: Record<string, string>;
  /** Additional provider-specific payload preserved on `BillingSubscription.providerMetadata`. */
  readonly providerMetadata?: Record<string, unknown>;
}
