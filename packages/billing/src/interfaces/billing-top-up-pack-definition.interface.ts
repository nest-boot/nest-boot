import type { BillingProviderProductMapping } from "./billing-provider-product-mapping.interface.js";

/** Declarative definition of a one-time prepaid Credits top-up pack in the application catalog. */
export interface BillingTopUpPackDefinition {
  /** Stable machine-readable pack key (such as `"credits_1000"`). */
  readonly key: string;
  /** Display name of the top-up pack. */
  readonly name: string;
  /** Optional human-readable description. */
  readonly description?: string;
  /** Display Credits granted upon payment (scaled by `credit.scale`), or atomic bigint directly. */
  readonly credits: number | bigint;
  /** Validity window in days after purchase (`365` by default; `null` for non-expiring Credits). */
  readonly expiresInDays?: number | null;
  /** Optional deduction priority override (defaults to `BILLING_GRANT_PRIORITY.TOP_UP` = `30`). */
  readonly priority?: number;
  /** Per-driver mapping (`{ stripe: { productId: "price_..." }, "waffo-pancake": { productId: "PROD_...", currency: "USD" } }`). */
  readonly providers: Readonly<Record<string, BillingProviderProductMapping>>;
}
