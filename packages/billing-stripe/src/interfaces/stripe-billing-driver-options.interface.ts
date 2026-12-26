import type { BillingStripeModuleOptions } from "./billing-stripe-module-options.interface.js";

/** Configuration options passed directly when instantiating `StripeBillingDriver`. */
export interface StripeBillingDriverOptions extends BillingStripeModuleOptions {
  /** Stripe webhook signing secret (`whsec_...`). */
  readonly webhookSecret: string;
}
