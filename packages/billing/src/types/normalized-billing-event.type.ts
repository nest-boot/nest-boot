import type { NormalizedPaymentRefundedEvent } from "../interfaces/normalized-payment-refunded-event.interface.js";
import type { NormalizedPaymentSucceededEvent } from "../interfaces/normalized-payment-succeeded-event.interface.js";
import type { NormalizedSubscriptionUpsertedEvent } from "../interfaces/normalized-subscription-upserted-event.interface.js";

/** Discriminated union of provider-agnostic billing lifecycle events. */
export type NormalizedBillingEvent =
  | NormalizedPaymentSucceededEvent
  | NormalizedPaymentRefundedEvent
  | NormalizedSubscriptionUpsertedEvent;
