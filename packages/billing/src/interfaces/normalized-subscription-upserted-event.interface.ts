import type { NormalizedSubscriptionSnapshot } from "./normalized-subscription-snapshot.interface.js";

/** Normalized subscription lifecycle synchronization event (JSON-safe for BullMQ queuing). */
export interface NormalizedSubscriptionUpsertedEvent {
  /** Discriminator tag. */
  readonly kind: "subscription.upserted";
  /** Provider-unique event deduplication key. */
  readonly externalEventId: string;
  /** ISO-8601 UTC timestamp when the event occurred. */
  readonly occurredAt: string;
  /** Local `BillingOrder.id` from initial checkout metadata, when available. */
  readonly orderId?: string;
  /** Local `Workspace.id` from metadata, when available. */
  readonly workspaceId?: string;
  /** Logical subscription slot name (defaults to `"default"`). */
  readonly subscriptionName?: string;
  /** Local plan catalog key resolved from metadata, when available. */
  readonly planKey?: string;
  /** Whether this event confirms payment for a new or renewed billing cycle and should grant cycle Credits. */
  readonly grantCycleCredits: boolean;
  /** Optional cycle key override (such as period number or period start ISO) for idempotent cycle grant keys. */
  readonly cycleKey?: string;
  /** Optional paid invoice/charge metadata when accompanying initial or renewal payment. */
  readonly payment?: {
    readonly externalPaymentId?: string;
    readonly amount?: string;
    readonly taxAmount?: string;
    readonly currency?: string;
    readonly invoiceUrl?: string;
  };
  /** Normalized subscription state snapshot. */
  readonly subscription: NormalizedSubscriptionSnapshot;
}
