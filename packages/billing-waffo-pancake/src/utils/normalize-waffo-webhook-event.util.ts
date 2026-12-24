import {
  BillingSubscriptionStatus,
  type NormalizedBillingEvent,
  parseCurrencyMinorUnits,
} from "@nest-boot/billing";
import type { WebhookEvent } from "@waffo/pancake-ts";

/**
 * Translates a verified Waffo Pancake `WebhookEvent` into zero or more `NormalizedBillingEvent` records.
 * @param event - Verified Waffo Pancake webhook event.
 * @returns Normalized billing domain events.
 */
export function normalizeWaffoWebhookEvent(
  event: WebhookEvent,
): NormalizedBillingEvent[] {
  const externalEventId = `${event.eventType}:${event.eventId}`;

  switch (event.eventType) {
    case "order.completed":
      return [normalizeOrderCompleted(externalEventId, event)];

    case "refund.succeeded":
      return [normalizeRefundSucceeded(externalEventId, event)];

    case "subscription.activated":
    case "subscription.renewed":
    case "subscription.recovered":
    case "subscription.plan_changed":
    case "subscription.canceling":
    case "subscription.uncanceled":
    case "subscription.past_due":
    case "subscription.canceled":
      return [normalizeSubscriptionEvent(externalEventId, event)];

    default:
      return [];
  }
}

/**
 * Normalizes a Waffo Pancake `order.completed` event into `payment.succeeded`.
 * @param externalEventId - Composite event identifier.
 * @param event - Verified Waffo webhook event.
 * @returns Normalized `payment.succeeded` event.
 */
function normalizeOrderCompleted(
  externalEventId: string,
  event: WebhookEvent,
): NormalizedBillingEvent {
  const { data } = event;
  const metadata = data.orderMetadata ?? {};
  const currency = data.currency.toUpperCase();
  const displayTotal = data.chargedAmount ?? data.listPrice?.total;
  const displayTax = data.listPrice?.taxAmount;

  return {
    kind: "payment.succeeded",
    externalEventId,
    occurredAt: data.paymentTimestamp ?? event.timestamp,
    orderId: data.orderMerchantExternalId ?? metadata.orderId,
    workspaceId: metadata.workspaceId,
    externalPaymentId: data.orderId,
    externalCustomerId: data.merchantProvidedBuyerIdentity,
    customerEmail: data.buyerEmail,
    amount: displayTotal
      ? parseCurrencyMinorUnits(displayTotal, currency)
      : undefined,
    taxAmount: displayTax
      ? parseCurrencyMinorUnits(displayTax, currency)
      : undefined,
    currency,
    metadata,
    providerMetadata: {
      waffoOrderId: data.orderId,
      waffoPaymentId: data.paymentId,
      storeId: event.storeId,
      paymentMethod: data.paymentMethod,
      paymentMethodBrand: data.paymentMethodBrand,
    },
  };
}

/**
 * Normalizes a Waffo Pancake `refund.succeeded` event into `payment.refunded`.
 * @param externalEventId - Composite event identifier.
 * @param event - Verified Waffo webhook event.
 * @returns Normalized `payment.refunded` event.
 */
function normalizeRefundSucceeded(
  externalEventId: string,
  event: WebhookEvent,
): NormalizedBillingEvent {
  const { data } = event;
  const metadata = data.orderMetadata ?? {};
  const currency = data.currency.toUpperCase();
  const refundedDisplay = data.refundedAmount ?? data.originalPayment?.total;
  const originalDisplay =
    data.originalChargedAmount ?? data.originalPayment?.total;

  const refundedMinor = refundedDisplay
    ? parseCurrencyMinorUnits(refundedDisplay, currency)
    : undefined;
  const originalMinor = originalDisplay
    ? parseCurrencyMinorUnits(originalDisplay, currency)
    : undefined;

  const isFullRefund =
    refundedMinor !== undefined && originalMinor !== undefined
      ? BigInt(refundedMinor) >= BigInt(originalMinor)
      : true;

  return {
    kind: "payment.refunded",
    externalEventId,
    occurredAt: data.refundCreatedAt ?? event.timestamp,
    orderId: data.orderMerchantExternalId ?? metadata.orderId,
    workspaceId: metadata.workspaceId,
    externalPaymentId: data.orderId,
    refundedAmount: refundedMinor,
    currency,
    isFullRefund,
    metadata,
    providerMetadata: {
      waffoOrderId: data.orderId,
      waffoPaymentId: data.paymentId,
      refundReason: data.refundReason,
    },
  };
}

/**
 * Normalizes a Waffo Pancake `subscription.*` event into `subscription.upserted`.
 * @param externalEventId - Composite event identifier.
 * @param event - Verified Waffo webhook event.
 * @returns Normalized `subscription.upserted` event.
 */
function normalizeSubscriptionEvent(
  externalEventId: string,
  event: WebhookEvent,
): NormalizedBillingEvent {
  const { data } = event;
  const metadata = data.orderMetadata ?? {};
  const productMetadata = data.productMetadata ?? {};
  const currency = data.currency.toUpperCase();

  const status = resolveWaffoSubscriptionStatus(
    event.eventType,
    data.orderStatus,
  );
  const cancelAtPeriodEnd =
    event.eventType === "subscription.canceling" ||
    data.orderStatus === "canceling";

  const grantCycleCredits =
    event.eventType === "subscription.activated" ||
    event.eventType === "subscription.renewed";

  const cycleKey =
    data.periodNumber !== undefined
      ? `period:${String(data.periodNumber)}`
      : (data.currentPeriodStart ?? event.eventId);

  const displayTotal = data.planPrice?.total;
  const displayTax = data.planPrice?.taxAmount;

  const isPlanChange = event.eventType === "subscription.plan_changed";
  const resolvedPlanKey = isPlanChange
    ? productMetadata.planKey
    : (productMetadata.planKey ?? metadata.itemKey);
  const resolvedProductId = isPlanChange
    ? productMetadata.productId
    : (productMetadata.productId ?? metadata.externalProductId);

  return {
    kind: "subscription.upserted",
    externalEventId,
    occurredAt: event.timestamp,
    orderId: data.orderMerchantExternalId ?? metadata.orderId,
    workspaceId: metadata.workspaceId,
    subscriptionName:
      productMetadata.subscriptionName ?? metadata.subscriptionName,
    planKey: resolvedPlanKey,
    grantCycleCredits,
    cycleKey,
    ...(grantCycleCredits
      ? {
          payment: {
            externalPaymentId: data.paymentId ?? data.orderId,
            amount: displayTotal
              ? parseCurrencyMinorUnits(displayTotal, currency)
              : undefined,
            taxAmount: displayTax
              ? parseCurrencyMinorUnits(displayTax, currency)
              : undefined,
            currency,
          },
        }
      : {}),
    subscription: {
      externalSubscriptionId: data.orderId,
      externalCustomerId: data.merchantProvidedBuyerIdentity,
      customerEmail: data.buyerEmail,
      externalProductId: resolvedProductId,
      status,
      currentPeriodStart: data.currentPeriodStart
        ? new Date(data.currentPeriodStart).toISOString()
        : undefined,
      currentPeriodEnd: data.currentPeriodEnd
        ? new Date(data.currentPeriodEnd).toISOString()
        : undefined,
      cancelAtPeriodEnd,
      canceledAt: data.canceledAt
        ? new Date(data.canceledAt).toISOString()
        : undefined,
      endedAt:
        status === BillingSubscriptionStatus.CANCELED && data.canceledAt
          ? new Date(data.canceledAt).toISOString()
          : undefined,
      metadata,
      providerMetadata: {
        waffoOrderStatus: data.orderStatus,
        storeId: event.storeId,
        billingPeriod: data.billingPeriod,
        periodNumber: data.periodNumber,
        productName: data.productName,
      },
    },
  };
}

/**
 * Maps Waffo Pancake subscription event types and order statuses onto `BillingSubscriptionStatus`.
 * @param eventType - Waffo webhook event type.
 * @param orderStatus - Waffo order status string.
 * @returns Normalized billing subscription status.
 */
function resolveWaffoSubscriptionStatus(
  eventType: string,
  orderStatus?: string,
): BillingSubscriptionStatus {
  if (eventType === "subscription.canceled") {
    return BillingSubscriptionStatus.CANCELED;
  }
  if (eventType === "subscription.past_due") {
    return BillingSubscriptionStatus.PAST_DUE;
  }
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
      return BillingSubscriptionStatus.EXPIRED;
    default:
      return BillingSubscriptionStatus.ACTIVE;
  }
}
