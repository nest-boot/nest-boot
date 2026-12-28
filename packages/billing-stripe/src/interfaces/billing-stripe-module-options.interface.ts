import type Stripe from "stripe";

import type { StripeCustomAmountOptions } from "./stripe-custom-amount-options.interface.js";

/** Configuration options for `BillingStripeModule.forRoot` / `forRootAsync` and `StripeBillingDriver`. */
export interface BillingStripeModuleOptions {
  /** Stripe secret API key (`sk_...`). Defaults to `STRIPE_SECRET_KEY` via `ConfigService`. */
  readonly apiKey?: string;
  /** Stripe webhook endpoint signing secret (`whsec_...`). Defaults to `STRIPE_WEBHOOK_SECRET` via `ConfigService`. */
  readonly webhookSecret?: string;
  /** Optional defaults for dynamic custom-amount one-time checkouts (`price_data`). */
  readonly customAmountPayment?: StripeCustomAmountOptions;
  /** Optional Stripe SDK configuration passed when constructing a new `Stripe` client. */
  readonly config?: Stripe.StripeConfig;
  /** Optional pre-configured `Stripe` SDK client instance (useful for custom transport or unit tests). */
  readonly client?: Stripe;
}
