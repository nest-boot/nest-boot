/** Mapping of a catalog plan or top-up pack to a specific payment driver's remote identifier. */
export interface BillingProviderProductMapping {
  /** Provider price ID (Stripe `price_xxx`) or product ID (Waffo `PROD_xxx`). */
  readonly productId: string;
  /** Optional ISO 4217 currency code required when creating sessions on providers like Waffo Pancake. */
  readonly currency?: string;
  /** Optional driver-specific checkout parameters merged into `providerOptions`. */
  readonly options?: Record<string, unknown>;
}
