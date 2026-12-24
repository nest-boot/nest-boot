import type { BillingOrderType } from "../enums/billing-order-type.enum.js";

/** Normalized input passed to `BillingDriver.createCheckoutSession`. */
export interface CreateCheckoutSessionParams {
  /** Purchase mode (`SUBSCRIPTION` or `TOP_UP`). */
  readonly mode: BillingOrderType;
  /** Local workspace UUIDv7 identifier. */
  readonly workspaceId: string;
  /** Local `BillingOrder` UUIDv7 identifier. */
  readonly orderId: string;
  /** Local catalog key (`planKey`, `topUpPackKey`, or `"$custom"`). */
  readonly itemKey: string;
  /** External provider price or product identifier from catalog mapping (optional when `customAmount` is supplied). */
  readonly externalProductId?: string;
  /** Dynamic charge total in ISO 4217 minor currency units when `mode === TOP_UP` uses custom-amount pricing. */
  readonly customAmount?: bigint;
  /** Optional display title for dynamic custom-amount checkout line items. */
  readonly customProductName?: string;
  /** Optional ISO 4217 currency code required by some providers (such as Waffo Pancake). */
  readonly currency?: string;
  /** Existing external customer identifier on this driver, if already known. */
  readonly externalCustomerId?: string;
  /** Customer email address to pre-fill on checkout. */
  readonly customerEmail?: string;
  /** Redirect URL after successful payment. */
  readonly successUrl?: string;
  /** Redirect URL if the customer cancels checkout. */
  readonly cancelUrl?: string;
  /** Optional trial period override in days (when supported by the provider). */
  readonly trialDays?: number;
  /** Optional readable promotion code string (such as `"LAUNCH50"`) pre-applied to the checkout session. */
  readonly promotionCode?: string;
  /** Whether to display a promotion/coupon code input on the hosted checkout page. */
  readonly allowPromotionCodes?: boolean;
  /** Flat key-value metadata forwarded to the payment provider for webhook correlation. */
  readonly metadata: Record<string, string>;
  /** Driver-specific escape-hatch options forwarded directly to the underlying SDK call. */
  readonly providerOptions?: Record<string, unknown>;
}
