/** Optional defaults for dynamic custom-amount one-time checkouts on `StripeBillingDriver`. */
export interface StripeCustomAmountOptions {
  /** Optional existing Stripe Product ID (`prod_...`) attached to inline `price_data` instead of ad-hoc `product_data`. */
  readonly productId?: string;
  /** Fallback line-item product name when both `productId` and `customProductName` are omitted (defaults to `"Credits Top-Up"`). */
  readonly productName?: string;
}
