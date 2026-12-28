import {
  BillingSubscriptionStatus,
  type NormalizedBillingEvent,
} from "@nest-boot/billing";
import type Stripe from "stripe";

import { normalizeStripeSubscription } from "./normalize-stripe-subscription.util.js";

/**
 * Translates a verified `Stripe.Event` into zero or more `NormalizedBillingEvent` records.
 * @param event - Verified Stripe webhook event object.
 * @returns Normalized billing domain events.
 */
export function normalizeStripeWebhookEvent(
  event: Stripe.Event,
): NormalizedBillingEvent[] {
  const occurredAt = new Date(event.created * 1000).toISOString();

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      return normalizeCheckoutCompleted(
        event.id,
        occurredAt,
        event.data.object,
      );

    case "invoice.paid":
      return normalizeInvoicePaid(event.id, occurredAt, event.data.object);

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return [
        normalizeSubscriptionLifecycle(
          event.id,
          event.type,
          occurredAt,
          event.data.object,
        ),
      ];

    case "charge.refunded":
      return normalizeChargeRefunded(event.id, occurredAt, event.data.object);

    default:
      return [];
  }
}

/**
 * Normalizes a paid one-time Stripe Checkout Session event into `payment.succeeded`.
 * @param externalEventId - Stripe event ID.
 * @param occurredAt - Event UTC ISO timestamp.
 * @param session - Stripe Checkout Session object.
 * @returns Zero or one `payment.succeeded` event.
 */
function normalizeCheckoutCompleted(
  externalEventId: string,
  occurredAt: string,
  session: Stripe.Checkout.Session,
): NormalizedBillingEvent[] {
  if (session.mode !== "payment" || session.payment_status !== "paid") {
    return [];
  }

  const metadata = cleanMetadata(session.metadata);
  const externalPaymentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? session.id);
  const externalCustomerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id;

  return [
    {
      kind: "payment.succeeded",
      externalEventId,
      occurredAt,
      orderId: metadata.orderId ?? session.client_reference_id ?? undefined,
      workspaceId: metadata.workspaceId,
      externalSessionId: session.id,
      externalPaymentId,
      externalCustomerId,
      customerEmail:
        session.customer_details?.email ?? session.customer_email ?? undefined,
      amount:
        session.amount_total !== null
          ? String(session.amount_total)
          : undefined,
      taxAmount:
        session.total_details?.amount_tax !== undefined &&
        session.total_details.amount_tax !== null
          ? String(session.total_details.amount_tax)
          : undefined,
      currency: session.currency?.toUpperCase(),
      metadata,
      providerMetadata: {
        stripeCheckoutSessionId: session.id,
      },
    },
  ];
}

/**
 * Normalizes a Stripe `invoice.paid` event for a subscription cycle into `subscription.upserted`.
 * @param externalEventId - Stripe event ID.
 * @param occurredAt - Event UTC ISO timestamp.
 * @param invoice - Stripe Invoice object.
 * @returns Zero or one `subscription.upserted` event.
 */
function normalizeInvoicePaid(
  externalEventId: string,
  occurredAt: string,
  invoice: Stripe.Invoice,
): NormalizedBillingEvent[] {
  const subDetails = invoice.parent?.subscription_details;
  const rawSubscription = subDetails?.subscription;
  const externalSubscriptionId =
    typeof rawSubscription === "string" ? rawSubscription : rawSubscription?.id;

  if (!externalSubscriptionId) {
    return [];
  }

  const metadata = {
    ...cleanMetadata(invoice.metadata),
    ...cleanMetadata(subDetails?.metadata),
  };

  const primaryLine =
    invoice.lines?.data?.find((line) => (line.amount ?? 0) >= 0) ??
    invoice.lines?.data?.[0];
  const linePeriod = primaryLine?.period;
  const periodStartIso = linePeriod?.start
    ? new Date(linePeriod.start * 1000).toISOString()
    : invoice.period_start
      ? new Date(invoice.period_start * 1000).toISOString()
      : undefined;
  const periodEndIso = linePeriod?.end
    ? new Date(linePeriod.end * 1000).toISOString()
    : invoice.period_end
      ? new Date(invoice.period_end * 1000).toISOString()
      : undefined;

  const rawPrice = primaryLine?.pricing?.price_details?.price;
  const externalProductId =
    typeof rawPrice === "string"
      ? rawPrice
      : (rawPrice?.id ?? metadata.externalProductId);

  const externalCustomerId =
    typeof invoice.customer === "string"
      ? invoice.customer
      : invoice.customer?.id;

  const taxTotal = invoice.total_taxes?.reduce(
    (sum, item) => sum + item.amount,
    0,
  );

  const isCycleReason =
    invoice.billing_reason === "subscription_create" ||
    invoice.billing_reason === "subscription_cycle" ||
    (!invoice.billing_reason && (invoice.amount_paid ?? 0) > 0);

  return [
    {
      kind: "subscription.upserted",
      externalEventId,
      occurredAt,
      orderId: metadata.orderId,
      workspaceId: metadata.workspaceId,
      subscriptionName: metadata.subscriptionName,
      planKey: metadata.itemKey,
      grantCycleCredits: isCycleReason,
      cycleKey: periodStartIso ?? invoice.id,
      payment: {
        externalPaymentId: invoice.id,
        amount: String(invoice.amount_paid ?? 0),
        taxAmount: taxTotal !== undefined ? String(taxTotal) : undefined,
        currency: invoice.currency?.toUpperCase(),
        invoiceUrl: invoice.hosted_invoice_url ?? undefined,
      },
      subscription: {
        externalSubscriptionId,
        externalCustomerId,
        customerEmail: invoice.customer_email ?? undefined,
        externalProductId,
        status: BillingSubscriptionStatus.ACTIVE,
        currentPeriodStart: periodStartIso,
        currentPeriodEnd: periodEndIso,
        metadata,
        providerMetadata: {
          latestInvoiceId: invoice.id,
          billingReason: invoice.billing_reason,
        },
      },
    },
  ];
}

/**
 * Normalizes a `customer.subscription.*` lifecycle event into `subscription.upserted`.
 * @param externalEventId - Stripe event ID.
 * @param eventType - Stripe event type string.
 * @param occurredAt - Event UTC ISO timestamp.
 * @param subscription - Stripe Subscription object.
 * @returns Normalized `subscription.upserted` event.
 */
function normalizeSubscriptionLifecycle(
  externalEventId: string,
  eventType: string,
  occurredAt: string,
  subscription: Stripe.Subscription,
): NormalizedBillingEvent {
  const normalized = normalizeStripeSubscription(subscription);
  const metadata = normalized.metadata ?? {};
  const grantTrialCredits =
    eventType === "customer.subscription.created" &&
    normalized.status === BillingSubscriptionStatus.TRIALING;

  return {
    kind: "subscription.upserted",
    externalEventId,
    occurredAt,
    orderId: metadata.orderId,
    workspaceId: metadata.workspaceId,
    subscriptionName: metadata.subscriptionName,
    planKey: metadata.itemKey,
    grantCycleCredits: grantTrialCredits,
    cycleKey: normalized.currentPeriodStart ?? subscription.id,
    subscription: normalized,
  };
}

/**
 * Normalizes a Stripe `charge.refunded` event into `payment.refunded`.
 * @param externalEventId - Stripe event ID.
 * @param occurredAt - Event UTC ISO timestamp.
 * @param charge - Stripe Charge object.
 * @returns Single `payment.refunded` event.
 */
function normalizeChargeRefunded(
  externalEventId: string,
  occurredAt: string,
  charge: Stripe.Charge,
): NormalizedBillingEvent[] {
  const metadata = cleanMetadata(charge.metadata);
  const externalPaymentId =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : (charge.payment_intent?.id ?? charge.id);

  return [
    {
      kind: "payment.refunded",
      externalEventId,
      occurredAt,
      orderId: metadata.orderId,
      workspaceId: metadata.workspaceId,
      externalPaymentId,
      refundedAmount: String(charge.amount_refunded),
      currency: charge.currency.toUpperCase(),
      isFullRefund: charge.refunded || charge.amount_refunded >= charge.amount,
      metadata,
      providerMetadata: {
        stripeChargeId: charge.id,
      },
    },
  ];
}

/**
 * Copies string entries from a nullable Stripe metadata dictionary.
 * @param raw - Stripe metadata object.
 * @returns Clean string-to-string metadata record.
 */
function cleanMetadata(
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
