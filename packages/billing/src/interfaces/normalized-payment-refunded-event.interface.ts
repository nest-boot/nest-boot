/** Normalized payment refund event (JSON-safe for BullMQ queuing). */
export interface NormalizedPaymentRefundedEvent {
  /** Discriminator tag. */
  readonly kind: "payment.refunded";
  /** Provider-unique event deduplication key. */
  readonly externalEventId: string;
  /** ISO-8601 UTC timestamp when the refund occurred. */
  readonly occurredAt: string;
  /** Local `BillingOrder.id` extracted from metadata or merchant external ID, when available. */
  readonly orderId?: string;
  /** Local `Workspace.id` extracted from metadata, when available. */
  readonly workspaceId?: string;
  /** Provider payment / order identifier being refunded. */
  readonly externalPaymentId: string;
  /** Refunded amount in minor currency units serialized as an integer string. */
  readonly refundedAmount?: string;
  /** Uppercase ISO 4217 currency code. */
  readonly currency?: string;
  /** Whether the entire original payment has been refunded. */
  readonly isFullRefund: boolean;
  /** Flat metadata forwarded from the order or payment. */
  readonly metadata: Record<string, string>;
  /** Extra provider payload details. */
  readonly providerMetadata?: Record<string, unknown>;
}
