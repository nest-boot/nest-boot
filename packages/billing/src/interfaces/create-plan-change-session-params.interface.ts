/** Normalized input passed to `BillingDriver.createPlanChangeSession`. */
export interface CreatePlanChangeSessionParams {
  /** Local workspace UUIDv7 identifier. */
  readonly workspaceId: string;
  /** Existing provider subscription identifier (`sub_...` on Stripe, `ORD_...` on Waffo Pancake). */
  readonly externalSubscriptionId: string;
  /** Target local catalog plan key (`planKey`). */
  readonly targetPlanKey: string;
  /** Target provider price or product identifier (`price_...` on Stripe, `PROD_...` on Waffo Pancake). */
  readonly targetExternalProductId: string;
  /** Optional ISO 4217 currency code required by some providers (such as Waffo Pancake). */
  readonly currency?: string;
  /** Existing external customer identifier on this driver, if already known. */
  readonly externalCustomerId?: string;
  /** Optional customer email address. */
  readonly customerEmail?: string;
  /** Optional URL to redirect the customer back to after confirming the plan change. */
  readonly returnUrl?: string;
  /** Optional readable promotion code string (such as `"UPGRADE20"`) applied to the target plan. */
  readonly promotionCode?: string;
  /** Whether to display a promotion code input on the confirmation page (when supported by the provider). */
  readonly allowPromotionCodes?: boolean;
  /** Flat key-value metadata forwarded to the payment provider when supported. */
  readonly metadata: Record<string, string>;
  /** Driver-specific escape-hatch options forwarded directly to the underlying SDK call. */
  readonly providerOptions?: Record<string, unknown>;
}
