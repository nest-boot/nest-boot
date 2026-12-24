/** Normalized one-time payment completion event (JSON-safe for BullMQ queuing). */
export interface NormalizedPaymentSucceededEvent {
  /** Discriminator tag. */
  readonly kind: "payment.succeeded";
  /** Provider-unique event deduplication key. */
  readonly externalEventId: string;
  /** ISO-8601 UTC timestamp when the event occurred. */
  readonly occurredAt: string;
  /** Local `BillingOrder.id` extracted from metadata or merchant external ID, when available. */
  readonly orderId?: string;
  /** Local `Workspace.id` extracted from metadata, when available. */
  readonly workspaceId?: string;
  /** Provider checkout session identifier, when available. */
  readonly externalSessionId?: string;
  /** Provider payment / order identifier. */
  readonly externalPaymentId: string;
  /** Provider customer identifier, when available. */
  readonly externalCustomerId?: string;
  /** Customer email address, when available. */
  readonly customerEmail?: string;
  /** Paid total in minor currency units serialized as an integer string (JSON-safe). */
  readonly amount?: string;
  /** Tax portion in minor currency units serialized as an integer string (JSON-safe). */
  readonly taxAmount?: string;
  /** Uppercase ISO 4217 currency code (such as `"USD"`). */
  readonly currency?: string;
  /** Hosted invoice or receipt URL, when provided. */
  readonly invoiceUrl?: string;
  /** Flat metadata forwarded through checkout. */
  readonly metadata: Record<string, string>;
  /** Extra provider payload details stored on `BillingOrder.providerMetadata`. */
  readonly providerMetadata?: Record<string, unknown>;
}
