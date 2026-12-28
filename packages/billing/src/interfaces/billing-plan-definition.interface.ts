import type { BillingProviderProductMapping } from "./billing-provider-product-mapping.interface.js";

/** Declarative definition of a recurring subscription plan in the application catalog. */
export interface BillingPlanDefinition {
  /** Stable machine-readable plan key (such as `"pro_monthly"`). */
  readonly key: string;
  /** Display name of the subscription plan. */
  readonly name: string;
  /** Optional human-readable description. */
  readonly description?: string;
  /** Logical subscription slot name (defaults to `"default"`). */
  readonly subscriptionName?: string;
  /** Display Credits automatically granted on each active/renewed billing cycle (scaled by `credit.scale`), or atomic bigint directly. */
  readonly includedCredits?: number | bigint;
  /** Optional priority override for cycle Credit grants (defaults to `BILLING_GRANT_PRIORITY.SUBSCRIPTION` = `10`). */
  readonly creditPriority?: number;
  /** Optional feature/entitlement flags unlocked while this plan is active or trialing. */
  readonly features?: readonly string[];
  /** Optional trial period in days passed when initiating checkout. */
  readonly trialDays?: number;
  /** Per-driver mapping (`{ stripe: { productId: "price_..." }, "waffo-pancake": { productId: "PROD_...", currency: "USD" } }`). */
  readonly providers: Readonly<Record<string, BillingProviderProductMapping>>;
}
